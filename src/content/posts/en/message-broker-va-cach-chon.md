---
title: "Message brokers: four problems with request-response and how to choose a broker"
description: "Why you need a message broker: four problems synchronous calls can't solve, what it costs you, how an event differs from a response, and how to choose between a database-as-queue, Redis, RabbitMQ, NATS, Pulsar and Kafka."
date: 2026-11-18
area: system-design
level: mid
kind: concept
series: backend-advanced
tags: [message-broker, async-messaging, pub-sub, load-leveling, skip-locked, rabbitmq]
---

> **Kafka and message brokers** series: **1. Message brokers: four problems with request-response and how to choose a broker** · [2. Why Kafka is fast and durable: the log, zero-copy, batching and replication](/en/posts/kafka-vi-sao-nhanh-va-ben) · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu)

Synchronous HTTP serves you well until one order has to notify five systems, one dead service drags a chain down, or a campaign knocks the database over. This post covers the four problems a broker solves, what it costs, and how to choose one in the right order. Read first: [Web and REST APIs](/en/posts/web-va-rest-api) and the `SKIP LOCKED` section of [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).

:::summary
- Request-response: latency is the **sum** of the calls, availability the **product**: three services at 99.9% give ~99.7%.
- A broker solves four problems: waiting, failing together, adding receivers, traffic spikes.
- The cost: eventual consistency, duplicates (idempotent consumers), ordering only within a partition, harder debugging.
- Choose: **delivery guarantee → functionality → performance → scalability → ecosystem**; only performance can be bought later.
- Trap #1: `save()` then `send()` is a dual write that can diverge; use a transactional outbox.

**Picture it:** a synchronous call is a phone call, both sides must be free at once; a broker is the post office, the sender drops the letter and leaves, the receiver picks it up when ready.
:::

::::sheet
### Request-response and its cost
The caller **waits** for the response, so it slows down and fails with every service it calls. Latency is the **sum** of the calls; availability is the **product**.

| Three services | Chain result |
| --- | --- |
| 99.9% available each | about 99.7% |
| 50 ms each | 150 ms wait |
| One is down | the whole chain fails |

### Four problems a broker solves
The sender drops a message at the **broker** and moves on; the broker delivers it to each receiver, like a post office.

- Waiting → **asynchrony**; the API only waits a few ms to write
- Failing together → **decoupling**; messages wait in the broker
- New receivers → **fan-out**, producer untouched
- Traffic spikes → **load levelling** in front of the database

### Pub/sub and fan-out
The producer publishes an event to a topic; whoever needs it subscribes. Each consumer group gets every message; within a group, the broker splits messages across instances.

```mermaid
flowchart TD
  A["Order service"] -->|OrderCreated| X[("Topic orders")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|new subscriber| E["Loyalty"]
```

### The operational cost
A broker trades four benefits for complexity, latency and cost. An **event** is a fact that happened, immutable and replayable; a **command** is an order for one party.

| Cost | How to live with it |
| --- | --- |
| Duplicates (at-least-once) | idempotent consumers |
| Order only within a partition | pick the right key |
| `save()` then `send()` diverge | transactional outbox |
| Poison messages | dead letter queue |

### Choosing a broker, in order
Performance can be bought; **delivery guarantees** and **features** can't. Filter on those first, then benchmark.

```mermaid
flowchart TD
  A["Delivery guarantee"] --> B["Features"]
  B --> C["Performance on your workload"]
  C --> D["Scalability"]
  D --> E["Ecosystem"]
```

### Remember
- Call directly when you need the result to continue.
- Pub/sub when you only announce something that happened.
- A DB table as a queue: `FOR UPDATE SKIP LOCKED`.
- Redis Pub/Sub: an offline consumer loses messages.
### Interview points
- What does a broker solve? → Asynchrony, decoupling, fan-out, load levelling.
- Event vs response? → Events are immutable, for many parties, replayable.
- What's wrong with `save()` then `send()`? → Dual write; use a transactional outbox.
### Common mistakes
- Picking the "fastest" broker before checking delivery guarantees.
- Sending a command and holding the request for a reply: a distributed monolith.
- Thinking address decoupling is enough; the message schema is still an API.
::::

::::lab
**Task:** The wallet publishes `TransferCompleted` to Kafka, `notification-service` reads it in a consumer group (Phase 3). Stop notification: transfers keep working, notifications arrive late but none are lost.

**Write yourself:** publishing after commit, the `@KafkaListener`, a synchronous REST version to compare · **Agent may help with:** pom, a KRaft Kafka compose, the counting script.

1. Create topic `wallet.transfer-completed` with 3 partitions; publish the event after commit, keyed by the sender account.
2. Create `notification-service` with a `@KafkaListener` in group `notification-service`, logging `NOTIFY … late=… ms`.
3. Transfer 5 times and count NOTIFY lines; stop notification-service, then transfer 10 more times.
4. Check LAG with `kafka-consumer-groups.sh --describe`; start the service again, check LAG and the log.
5. Switch the wallet to call `POST /notifications` synchronously inside the transaction; stop notification, transfer 10 times, count new `transfer` rows.

### What you should see
```text
== KAFKA: notification DOWN
transfers: 201x10
notified = 5
group notification-service: committed=5 log-end=15 LAG=10
notified = 15
group notification-service: committed=15 log-end=15 LAG=0
slowest notification late = 15106 ms
== REST: wallet calls notification-service inside the transfer
notification DOWN: 503x10
transfer rows added = 3  (3 + 0)
```

### Break it
Start it again under a new group `notification-v2` with `auto-offset-reset=latest`: `notified` stays at 5, the old group still has `LAG=10`, the new one `LAG=0`. The 10 notifications from the downtime are gone for good.

### Questions the agent asks you
- The wallet commits, then crashes before `send()`: the event is lost, what fixes it?
- The consumer finishes the work, dies before committing the offset: then what?
- Why key by the sender account, and which partition do all events land in here?
::::

## 1. Request-response: synchronous, blocking, coupled

**Key idea:** the caller **waits** for the response, so it slows down and fails along with every service it calls.

```mermaid
sequenceDiagram
  participant A as Service A
  participant B as Service B
  participant C as Service C
  Note over A,C: Synchronous
  A->>B: request
  B-->>A: response (A is blocked)
  A->>C: request
  C-->>A: response (A is blocked)
  Note over A: only now does other work
  Note over A,C: Asynchronous
  A-)B: message
  A-)C: message
  Note over A: does other work right away
  B--)A: result (whenever ready)
  C--)A: result (whenever ready)
```

Latency is the **sum** of the calls, success rate the **product**: three services at 99.9% give a chain of roughly 99.7%.

::::deep[Synchronous, blocking, coupled]
| Property | Meaning |
| --- | --- |
| Synchronous | The result has to be available during the call |
| Blocking | The caller's thread is held for the whole wait, including network time |
| Coupled | The caller must know the callee's address and API, and both must be up at once |

When one link is a third party you don't control (a payment gateway, an SMS carrier), timeouts, retries and circuit breakers are the minimum defence for synchronous calls: [the timeouts, retries and circuit breakers post](/en/posts/timeout-retry-va-circuit-breaker).
::::

## 2. Problem 01: sending the same message to several services

**Key idea:** send **once**, to the broker, and move on; the broker delivers to each receiver.

Order has to tell Inventory, Notification and Analytics: three calls, three waits. A broker delivers instead, by **push** (RabbitMQ) or **pull** (Kafka).

**Benefit 1: asynchronous communication.** The create-order API only waits to write to the broker (a few ms).

## 3. Problem 02: everyone has to know everyone, and they fail together

**Key idea:** producers and consumers only know the broker, not each other, so one dying doesn't take the other down.

When B slows down, A's threads are held, its pool runs dry and timeouts propagate to the client: a **cascading failure**. With a broker, a **producer** publishes to a **topic** and a **consumer** subscribes.

**Benefit 2: decoupling.** If a consumer dies, messages wait in the broker; when it comes back, it picks up where it left off.

:::pitfall[Decoupling addresses is not decoupling data]{level=senior}
Changing `amount` from an integer to a string breaks every consumer. Treat the schema as an API: compatible changes only, and a schema registry (Avro, Protobuf, JSON Schema).
:::

::::deep[Push, pull and the message schema]
- With direct calls, Order also handles three kinds of failure. Push: the broker pushes to consumers; pull: consumers fetch it themselves. API latency no longer depends on the slowest service downstream.
- With direct calls, A has to know the addresses of B, C and D. A producer may publish to a topic, or an exchange/queue depending on the broker. If the producer dies, consumers simply have nothing to do.
- Renaming a field breaks consumers too, and you only find out once the message is already in the topic. Version the schema; a compatible change is adding fields with defaults; a schema registry rejects breaking changes at the producer.
::::

## 4. Problem 03: adding a new service without touching the old ones

**Key idea:** adding a receiver is just adding a consumer that subscribes; the producer doesn't change a line.

Loyalty service E needs every order: with direct calls, the Order team has to change code and redeploy.

```mermaid
flowchart LR
  A[Order service] -->|publish OrderCreated| X[(Topic orders)]
  X --> B[Inventory]
  X --> C[Notification]
  X --> D[Analytics]
  X -.->|new subscriber, A unchanged| E[Loyalty]
```

**Benefit 3: scalability.** Every consumer group receives every message (fan-out); within a group, the broker spreads messages across instances.

:::tradeoff[Pub/sub fan-out vs calling each service directly]{level=mid}
| | Direct calls (HTTP/gRPC) | Pub/sub |
| --- | --- | --- |
| Gain | Easy to understand and debug, immediate result | New consumers need no producer change; a dead consumer doesn't drag the producer |
| Cost | Must know every recipient, latencies add up | Nobody "answers", flows are hard to trace, eventual consistency |
| Use when | The caller **needs the result to continue** (check stock) | The caller only **announces something that happened** |
:::

::::deep[Consumer groups and competing consumers]
- Direct calls also add a failure point, and load-balancing across several instances of E would mean A doing load balancing itself, which isn't A's job. With pub/sub, A publishes an event to topic X and whoever needs it subscribes to X.
- **Kafka**: that's the **consumer group**, where each partition is assigned to exactly one consumer in the group.
- **RabbitMQ**: several consumers read the same queue (competing consumers); fan-out uses an exchange bound to several queues.
::::

## 5. Problem 04: a traffic spike takes the database down

**Key idea:** put a queue in front of the database: it absorbs the peak, workers drain it at the rate the DB can sustain, nothing is lost.

IoT or click events written straight to the DB: normally 2,000 writes/s, 30,000 at peak, the DB handles ~8,000. Rate limiting protects the DB but **loses data**; a queue as a buffer (load levelling) doesn't.

```mermaid
flowchart LR
  D1[IoT devices] --> Q[(Queue / topic)]
  D2[Mobile app] --> Q
  D3[Web tracking] --> Q
  Q -->|steady rate, batched writes| W[Workers]
  W --> DB[(Database)]
```

**Benefit 4: reliability.** The DB sees a flat load, like a reservoir holding back a flood; workers write in batches (500 rows per `INSERT`), far cheaper than 500 single-row writes.

::::deep[Rate limiting or a queue, and sizing the queue for a peak]
:::tradeoff[Rate limiting vs a queue as a buffer when traffic exceeds capacity]{level=mid}
- **Rate limiting** fits when the excess can be dropped (reads, abused public APIs) or when the client needs to know immediately that it was refused (HTTP 429). Simple, no new infrastructure, but requests are lost or delayed.
- **A queue** fits when the data must be kept and late processing is acceptable (event tracking, IoT, logs, email). No data loss, but you run a broker, results arrive later, and the queue must hold the whole peak.
- Usually you combine both. Size it: a 30,000/s peak lasting 10 minutes drained at 8,000/s needs room for about (30,000 − 8,000) × 600 ≈ 13 million messages, and roughly another 27 minutes to drain.
:::

Rate limiting may also force clients to retry. The pool runs out and the DB falls over, taking unrelated features that **share the database** with it. Peaks come at rush hour or during a marketing campaign.
::::

## 6. Message brokers: definition, benefits and costs

**Key idea:** a broker sits in the middle accepting and delivering messages, trading four benefits for complexity, latency and operational cost.

| In production | How to live with it |
| --- | --- |
| **Eventual consistency** | Accept that data matches after a delay |
| **Duplicates** (at-least-once) | **Idempotent** consumers: reprocessing doesn't change the result |
| **Ordering** | Holds only within a partition, or a queue with one consumer |
| **Harder debugging** | Correlation ids, distributed tracing |
| **Poison messages** | A dead letter queue (DLQ) |

:::pitfall[Writing to the database and then publishing is a dual write that can diverge]{level=senior}
`orderRepository.save(order); kafkaTemplate.send("orders", event);`: commit succeeds but publish fails and nobody learns the order exists; publish first and roll back and it's the reverse.

The standard fix is the **transactional outbox**: write the event to an `outbox` table in the same transaction; a relay (such as Debezium) pushes it to the broker. Details: [dual write, exactly-once and ordering](/en/posts/kafka-dual-write-exactly-once-va-thu-tu); across services you need a saga ([distributed transactions](/en/posts/distributed-transaction-saga-2pc-outbox)).
:::

::::deep[Outbox, a distributed monolith and publishing inside a transaction]
| Benefit | Cost |
| --- | --- |
| Asynchronous, faster APIs | **Complexity**: one more system, more failure paths |
| Decoupling, fault isolation | Higher end-to-end **latency**, no immediate result |
| Scaling via fan-out and consumer groups | **Operational overhead**: clusters, monitoring, upgrades, security |
| Load levelling, database protection | Infrastructure and training **cost** |

There's no shared transaction between the DB and the broker. Publishing first and then rolling back means other services learn about an order that doesn't exist. The outbox relay is a poller, or CDC reading the binlog/WAL; it's at-least-once, so consumers still need to be idempotent. The dual write post explains why emitting first or wrapping both in a transaction still breaks. The outbox only fixes the dual write inside one service. A poison message is one that keeps failing; a DLQ is a separate queue for failed messages. Most brokers deliver at-least-once.

:::pitfall[A distributed monolith over a message bus]{level=senior}
Service A publishes a command and then **waits** for service B's reply on another topic, while B waits on C. That system is just as coupled as HTTP, only slower and harder to debug.

The signs: deploying one service means deploying another with it, one topic going down stops everything, and messages are full of fields only one consumer understands.

A broker doesn't create decoupling by itself; sound service boundaries and messages that describe **business facts** do. Post 4 of this series dissects exactly such a request-reply-over-Kafka design.
:::

The opposite mistake is just as common: putting the publish or an HTTP call **inside** the `@Transactional` method "to be safe". The transaction waits on the network while holding its locks. How to spot this kind of stalled transaction (`idle in transaction`, `Sleep` in the processlist) and fix it is in [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim).
::::

## 7. How an event differs from a response

**Key idea:** a response answers one party and changes over time; an event is something that happened, immutable, replayable, valuable to many.

| | Response | Event |
| --- | --- | --- |
| Sent to | One client | Anyone interested |
| Content | Changes over time | **Immutable** |
| Communication | Synchronous | Asynchronous |

"The balance is 1,200,000" is a response; "At 09:15 on 18 Nov account 42 topped up 200,000" is an event, true forever, so it can be kept and **replayed** to rebuild state.

**An event is not a command:** an event ("OrderPlaced") is past tense and doesn't care who handles it; a command ("ReserveStock") instructs a specific party and expects an outcome. Commands on a shared event topic are a design smell.

::::deep[Event streaming, the parts of Kafka and share groups in Kafka 4.x]
| | Response | Event |
| --- | --- | --- |
| Sent to | Exactly the client that made the request | Anyone interested; the sender doesn't know who |
| Content | Can vary over time (current balance) | **Immutable**: something that happened and can't be changed |
| Value | To one party | A business fact valuable to several services |
| Communication | Synchronous | Asynchronous |

Replaying events also lets you reprocess after a bug fix. Post 4 of the series relies on the event/command distinction. A common anti-pattern that comes from mixing the two up: using a broker as a synchronous call — send a command and hold the HTTP request open waiting for a reply.

Kafka describes itself as a **distributed event streaming platform**, not just a message broker. An **event streaming** platform has to handle three things: getting events in and out, **storing** them durably according to retention, and preserving **order**.

*Streaming* (moving a flow of events) is not *stream processing* (computing over it, as Kafka Streams or Flink do).

Kafka was built at LinkedIn and open-sourced in 2011. Around its storage core sit Kafka Connect (data integration), Kafka Streams/ksqlDB (stream processing) and five API families: Producer, Consumer, Streams, Connect and Admin.

:::til[Kafka 4.x adds "share groups": queue-style consumption on Kafka topics]{level=senior}
A classic consumer group assigns each partition to exactly one consumer, so parallelism is capped by the partition count and there's no per-message ack.

KIP-932, "Queues for Kafka", adds **share groups**: many consumers can read the same partition, and each record is individually acknowledged, released or rejected, with a delivery count. It was early access in Kafka 4.0 and preview in 4.1; check its status in the version you run before using it in production.
:::
::::

## 8. In what order should you evaluate a broker

**Key idea:** filter by delivery guarantee and functionality first, then measure performance on your own workload.

| # | Criterion | What to check |
| --- | --- | --- |
| 1 | **Delivery guarantee** | at-most-once (may lose), at-least-once (may duplicate), exactly-once (narrow scope) |
| 2 | **Functionality** | Routing, delays, priority, replay, ordering, retention, multi-tenancy, transactions |
| 3 | **Performance** | Throughput, latency, measured **on your own workload** |
| 4 | **Scalability** | Adding nodes, partitions, limits on topic/queue counts |
| 5 | **Ecosystem** | Clients, connectors, monitoring, managed offerings, people who can run it |

:::tradeoff[Why delivery guarantees and features come before performance]{level=mid}
Performance can be bought (nodes, partitions, tuning); guarantees and features are architectural. Redis Pub/Sub is extremely fast, but an offline consumer loses messages, so it's unusable for payments. Conversely, logging a million events per second tolerates losing a few but not a broker that tops out at 20,000/s.
:::

| Broker | Delivery guarantee | Strengths | Good fit |
| --- | --- | --- | --- |
| Database table | exactly-once within a transaction | Consistent with business data, no new infra | Internal jobs, outbox, moderate load |
| Redis Streams | at-least-once | Low latency, already deployed | Lightweight queues, short-lived data |
| RabbitMQ | at-least-once | Routing, delays, priority, RPC | Task queues, business workflows |
| NATS (JetStream) | at-most-once (core) / at-least-once | Lightweight, low latency, subject routing | Service messaging, edge/IoT |
| Pulsar | at-least-once, with transactions | Multi-tenancy, queue + stream, geo | Multi-tenant platforms |
| Kafka | at-least-once, exactly-once within Kafka | Throughput, retention, replay, ecosystem | Event streaming, data pipelines, CDC |

### 8.1. A database as a queue

Producers `INSERT` a `NEW` row, a worker flips it to `IN_PROCESSING`, then `DONE`. Gain: nothing new to run, and business data and job are written in **the same transaction**, so no dual write (the idea behind the outbox). Cost: the DB becomes the bottleneck, retries/backoff are yours, no fan-out, retention or consumer groups.

Two workers running `SELECT ... WHERE status = 'NEW' LIMIT 1` grab the same order: use `FOR UPDATE SKIP LOCKED` (PostgreSQL 9.5+, MySQL 8.0+) and do the work **after** the commit.

::::deep[Case study of a drinks queue: the order_queue table, SKIP LOCKED and leases]
Error handling you build yourself includes a worker dying mid-job. `SKIP LOCKED` lets the database lock rows and **skip rows that are already locked**; the claim query commits immediately, so the work holds no locks.

A conference paper (IEOM 2021) describes a Starbucks-style ordering system that uses a table as its queue, one row per order with `order_no`, `status` and `updated_at`:

| order_no | status | updated_at |
| --- | --- | --- |
| 34 | DONE | 12:11:00 |
| 35 | IN_PROCESSING | 12:11:02 |
| 36 | IN_PROCESSING | 12:11:03 |
| 37 | NEW | 12:11:08 |

At the scale of one store a table is the right call: nothing new to run, and the pickup screen is just a `SELECT`. But two workers running `SELECT ... LIMIT 1` will both grab order 37.

My version of the table and the claim query, run on PostgreSQL 16 with two concurrent workers: worker 1 got orders 1–5, worker 2 got 6–10, no overlap.

```sql
CREATE TABLE order_queue (
  id           bigserial PRIMARY KEY,
  order_no     bigint      NOT NULL UNIQUE,      -- prevents duplicate orders
  payload      jsonb       NOT NULL,
  status       text        NOT NULL DEFAULT 'NEW',
  attempts     int         NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(), -- for retries with backoff
  locked_until timestamptz,                       -- lease: past it, assume the worker died
  updated_at   timestamptz NOT NULL DEFAULT now()
);
-- partial index: only rows still waiting, so it stays small and hot
CREATE INDEX order_queue_ready ON order_queue (available_at, id) WHERE status = 'NEW';

-- A worker claims up to 5 jobs without touching jobs other workers hold
WITH next AS (
  SELECT id FROM order_queue
  WHERE status = 'NEW' AND available_at <= now()
  ORDER BY id
  LIMIT 5
  FOR UPDATE SKIP LOCKED
)
UPDATE order_queue q
SET status = 'IN_PROCESSING', attempts = q.attempts + 1,
    locked_until = now() + interval '5 minutes', updated_at = now()
FROM next
WHERE q.id = next.id
RETURNING q.order_no, q.payload;
```

The `UPDATE` runs in a short transaction and commits immediately; the actual work (making the drink, or calling an external API) happens **after** the commit. A periodic sweeper returns expired leases to the queue:

```sql
UPDATE order_queue
SET status = 'NEW', available_at = now() + (attempts * interval '30 seconds'), updated_at = now()
WHERE status = 'IN_PROCESSING' AND locked_until < now() AND attempts < 5;
-- attempts >= 5: move to 'FAILED' for a human to look at (dead letter)
```

:::pitfall[Holding the transaction open while processing a job breaks a table-based queue]{level=senior}
If a worker runs `SELECT ... FOR UPDATE SKIP LOCKED`, spends 30 seconds calling an external API, and only then runs `UPDATE ... 'DONE'` and commits, every worker holds a transaction and a connection the whole time. The pool runs dry quickly. In PostgreSQL, long transactions also stop VACUUM from cleaning dead tuples, so the queue table (updated constantly) bloats and slows down.

Do it in steps: transaction 1 marks the job `IN_PROCESSING` with `locked_until` and commits; process outside any transaction; transaction 2 marks it `DONE`. If the worker dies in between, the lease expires and the job is handed out again.
:::
::::

### 8.2. Redis

Gain: often already there as a cache, sub-millisecond latency, simple API. Cost: durability depends on RDB/AOF, failover can lose recent writes, RAM is expensive. **List** and **Pub/Sub** are at-most-once; **Streams** is at-least-once, the closest to Kafka.

:::pitfall[Redis Pub/Sub is not a message queue]{level=mid}
Only subscribers **connected** at publish time get the message; a restart or deploy and it's gone. Fine for local cache invalidation or live UI updates; for at-least-once use Streams with `XACK`.
:::

::::deep[Redis's three mechanisms: List, Pub/Sub and Streams]
Failover can lose recent writes because replication is async; Redis also has few broker features. Streams use consumer groups. Lost Pub/Sub messages leave no log and get no retry; a few seconds of network trouble is enough. Still enable AOF if you can't afford to lose data on a Redis restart.

| Mechanism | Guarantee | Notes |
| --- | --- | --- |
| **List** (`LPUSH` + `BRPOP`) | at-most-once | A worker that pops and then crashes loses the message. The "reliable queue" pattern with `LMOVE`/`BLMOVE` into an in-progress list, removed on completion, gets you at-least-once, but you must clean up the in-progress list yourself. |
| **Pub/Sub** | at-most-once | Fire-and-forget: a subscriber not connected at publish time never gets it. Nothing is stored. |
| **Streams** (`XADD`, `XREADGROUP`, `XACK`) | at-least-once | Consumer groups, a pending entries list (PEL), `XAUTOCLAIM` to take over a dead consumer's messages. The closest thing to Kafka inside Redis. |

When to pick a list, a stream or a real broker for a given job: see [Redis: choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te). It also covers the reliable-queue pattern and a ZSET delay queue (and the read-then-delete bug that processes jobs twice).
::::

### 8.3. RabbitMQ

Gain: routing through exchanges, delays, priority, request-reply. Cost: messages are deleted on ack so no replay, medium throughput.

### 8.4. NATS

Gain: raw performance, subject routing (`orders.*`), a single small binary. Cost: **core NATS** is at-most-once, queue groups lose ordering.

### 8.5. Pulsar

Gain: stateless brokers separated from BookKeeper, both queueing and streaming, multi-tenancy. Cost: heavy to operate, smaller ecosystem.

### 8.6. Kafka

Gain: very high throughput, replay by offset, many independent groups, the largest ecosystem. Cost: no rich routing, delays or priority; parallelism capped by partition count.

:::pitfall[Someone else's benchmark doesn't answer your question]{level=mid}
Vendors pick message sizes, partitions, `acks`, fsync and hardware that flatter them. Measure yourself: real message sizes, the guarantee you need (`acks=all`, replication factor 3), p99 not just averages, long runs including a node failure.
:::

::::deep[Broker details]
- **RabbitMQ**: exchanges direct, topic, fanout, headers; at-least-once with publisher confirms and consumer acks; delays via a plugin; request-reply with `reply_to` + `correlation_id`; low latency, clients for every language (AMQP); resource-hungry with long queues; a small streaming ecosystem. Since 3.9 (2021) there are **RabbitMQ Streams**, a log-style queue that isn't consumed destructively and can be re-read from an offset; "no replay" only applies to classic and quorum queues. RabbitMQ 4.0 removed classic mirrored queues; for replication use **quorum queues** (Raft). Kafka vs RabbitMQ and pushing realtime data to clients: [Communication in system design, part 2](/en/posts/giao-tiep-realtime-va-message-broker).
- **NATS**: little to operate; queue groups distribute randomly. Since 2.2 (2021), **JetStream** adds durable storage, replication, acks, replay, at-least-once and dedupe by message id. "Faster than Kafka" usually compares core NATS (nothing on disk) with Kafka (a replicated log), which isn't fair.
- **Pulsar**: the same topic/partition model as Kafka; adding brokers doesn't move data; queueing via shared subscriptions with per-message acks; geo-replication and tiered storage; operating means brokers + BookKeeper + a metadata store. Often rated "below Kafka" on performance; that's contested and depends on who ran the benchmark. Kafka has tiered storage now too (KIP-405, GA since 3.9).
- **Kafka**: a distributed log; messages are appended to partitions and kept according to retention (days, weeks, or forever with log compaction) rather than deleted on read; each consumer group tracks its own offsets (how far it has read). Popular but **not a silver bullet**. Per-partition ordering; ecosystem includes Connect, Streams, Schema Registry, many managed services. Latency isn't the lowest; running a cluster isn't trivial (although KRaft in Kafka 4.0 finally removed ZooKeeper). Example: Kafka as the intake for 333K heartbeats/s, each worker holding timers per partition.
- **Benchmarks**: "NATS is faster than Kafka" or "Pulsar is slower than Kafka" can each be true or false depending on how you measure. Run long enough to get past the page cache.
::::

## Exercises

### Exercise 1: Pick a broker for three systems

Pick a broker and justify it in the order delivery guarantee → functionality → performance → scalability → ecosystem:

- (a) A small shop: one Spring Boot service + PostgreSQL, sends an email after each order, about 2,000 orders/day.
- (b) User behaviour tracking: 200,000 events/s, used by many teams, must be re-readable for 7 days.
- (c) Background tasks with priorities (VIP first) and scheduling ("run in 15 minutes").

::::deep[Solution to Exercise 1: a database table, Kafka, RabbitMQ]
- (a) **A database table as the queue** (or outbox + `SKIP LOCKED`). It needs at-least-once and consistency with the order: writing the order and the email job in one transaction is the strongest guarantee available. 2,000 orders a day is far too small to justify a broker cluster. A duplicate email is tolerable, but storing `email_sent_at` avoids most of them.
- (b) **Kafka**. High throughput, 7-day retention for replay, many teams as independent consumer groups, Connect for loading the warehouse. At-least-once is enough; you could even relax to `acks=1` if losing a tiny fraction is acceptable.
- (c) **RabbitMQ**. It has priority queues and delayed messages (the delayed message exchange plugin, or TTL + dead letter exchange), per-message acks and routing by task type. Kafka has no built-in priority or delay; faking them with multiple topics and consumers that sleep is needless complexity.
::::

## Remember

- [ ] Name the four problems of request-response and the benefit a broker brings for each.
- [ ] Explain why `save()` then `send()` can diverge and how the outbox fixes it.
- [ ] Tell an event, a command and a response apart with an example.
- [ ] State the five broker criteria in order, and why performance isn't first.
- [ ] Know when a database table with `SKIP LOCKED` is enough and when to move to a broker.
- [ ] Remember Redis Pub/Sub loses messages while a consumer is offline.

## Useful phrases for interviews

- "Request-response couples latency and availability: the chain is only as fast as its sum and only as reliable as its product."
- "I'd publish an event rather than call each downstream service, so adding a consumer doesn't touch the producer."
- "The queue acts as a buffer for load levelling; the database sees a flat line instead of a spike."
- "When I choose a broker, I start with the delivery guarantee and the features we need, and only then benchmark performance on our own workload."
- "Because delivery is at-least-once, every consumer has to be idempotent."
- "To avoid a dual write, I'd use a transactional outbox and relay the events with CDC."
- "At this scale a table with `SKIP LOCKED` is enough; I wouldn't introduce a Kafka cluster for two thousand jobs a day."
- "Decoupling addresses isn't decoupling data — the message schema is still a contract we have to version."
