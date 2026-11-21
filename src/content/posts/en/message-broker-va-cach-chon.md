---
title: "Message brokers: four problems with request-response and how to choose a broker"
description: "Why you need a message broker: four problems synchronous calls can't solve (sending to many services, failing together, adding a consumer, traffic spikes), what it costs you, how an event differs from a response, and how to choose between a database-as-queue, Redis, RabbitMQ, NATS, Pulsar and Kafka."
date: 2026-11-18
area: system-design
level: mid
kind: concept
series: backend-advanced
tags: [message-broker, async-messaging, pub-sub, load-leveling, skip-locked, rabbitmq]
---

> **Kafka and message brokers** series: **1. Message brokers: four problems with request-response and how to choose a broker** · [2. Why Kafka is fast and durable: the log, zero-copy, batching and replication](/en/posts/kafka-vi-sao-nhanh-va-ben) · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu) · [4. Case study: a synchronous fraud check over Kafka and Redis — good idea or not?](/en/posts/kafka-request-reply-case-study) · [5. CCDAK review: 40 Kafka questions worth remembering](/en/posts/on-thi-ccdak)

Synchronous HTTP serves you well for a long time — until one order has to notify five systems, one dead service drags a whole chain down, or a marketing campaign knocks the database over. This post covers the four problems a message broker solves, what it costs, and how to choose a broker in the right order. Read first: [Web and REST APIs](/en/posts/web-va-rest-api) (the request-response model) and the `SKIP LOCKED` section of [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).

:::summary
- Request-response: latency is the **sum** of the calls, availability the **product**. Three services at 99.9% give a chain of ~99.7%.
- A broker solves four problems: waiting (async), failing together (decoupling), adding receivers (fan-out), traffic spikes (load levelling).
- The cost: eventual consistency, duplicates (consumers must be idempotent), ordering only within a partition, harder debugging, one more system to run.
- An event is something that happened: immutable, replayable. A response is for one party. A command is an instruction to a specific party.
- Choose a broker in order: **delivery guarantee → functionality → performance → scalability → ecosystem**.
- Key trade-off: you can buy more performance, but not delivery guarantees or features.
- Trap #1: `save()` then `send()` is a dual write; the two can diverge. Use a transactional outbox.

**Picture it:** a synchronous call is a phone call — both sides must be free at once; a broker is the post office — the sender drops the letter and leaves, the receiver picks it up when ready.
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

**Key idea:** the caller sends a request and then **waits** for the response, so it slows down and fails along with every service it calls.

- **Synchronous**: the result has to be available during the call.
- **Blocking**: the caller's thread is held for the whole wait, including time spent on the network.
- **Coupled**: the caller must know the callee's address and API, and both must be up at the same time.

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

The latency of a synchronous chain is the **sum** of the calls. Its success rate is the **product** of each service's success rate: three services at 99.9% give a chain of roughly 99.7%.

When one link is a third party you don't control (a payment gateway, an SMS carrier), timeouts, retries and circuit breakers are the minimum defence for synchronous calls. See [the timeouts, retries and circuit breakers post](/en/posts/timeout-retry-va-circuit-breaker).

## 2. Problem 01: sending the same message to several services

**Key idea:** the sender sends **once**, to the broker, and moves on; the broker delivers to each receiver.

**Context.** When an order is created, the Order service has to tell Inventory, Notification and Analytics. With request-response, Order makes three calls, waits three times and handles three kinds of failure.

**Solution.** The broker delivers the message to B, C and D in one of two ways:

- **Push**: the broker pushes to consumers (RabbitMQ).
- **Pull**: consumers fetch it themselves (Kafka).

**Benefit 1: asynchronous communication.** The create-order API's latency is now just the time to write to the broker (a few ms), independent of the slowest service downstream.

## 3. Problem 02: everyone has to know everyone, and they fail together

**Key idea:** producers and consumers only know the broker's address, not each other, so one side dying doesn't take the other down.

**Context.** A has to know the addresses of B, C and D. When B fails or slows down, A's threads are held, its connection pool runs dry and timeouts propagate back to the client. That's a **cascading failure** — one failure spreading down the chain.

**Solution.** Split the roles:

- A **producer** only publishes messages to a **topic** (or an exchange/queue, depending on the broker).
- A **consumer** subscribes to the topic and processes the messages.

**Benefit 2: decoupling and fault isolation.** If a consumer dies, messages wait in the broker; when it comes back, it picks up where it left off. If the producer dies, consumers simply have nothing to do.

:::pitfall[Decoupling addresses is not decoupling data]{level=senior}
Producers and consumers don't call each other, but they still share the **message format**. Renaming a field or changing `amount` from an integer to a string breaks every consumer, and you only find out once the message is already in the topic.

Treat the message schema as an API: version it, make only compatible changes (add fields with defaults), and use a schema registry (Avro, Protobuf, JSON Schema) to reject breaking changes at the producer.
:::

## 4. Problem 03: adding a new service without touching the old ones

**Key idea:** with pub/sub, adding a receiver is just adding a consumer that subscribes to the topic; the producer doesn't change a single line.

**Context.** A new team is building loyalty points (service E) and needs to know about every order. With request-response, the Order team has to add another call, redeploy and take on another failure point. Load-balancing across several instances of E would mean A doing load balancing itself, which isn't A's job.

**Solution: pub/sub and fan-out.** A publishes an event to topic X. Whoever needs it subscribes to X.

```mermaid
flowchart LR
  A[Order service] -->|publish OrderCreated| X[(Topic orders)]
  X --> B[Inventory]
  X --> C[Notification]
  X --> D[Analytics]
  X -.->|new subscriber, A unchanged| E[Loyalty]
```

**Benefit 3: scalability.** Every consumer group receives every message (fan-out). Within a group, the broker spreads messages across instances (load balancing).

- **Kafka**: that's the **consumer group**, where each partition is assigned to exactly one consumer in the group.
- **RabbitMQ**: several consumers read the same queue (competing consumers); fan-out uses an exchange bound to several queues.

:::tradeoff[Pub/sub fan-out vs calling each service directly]{level=mid}
- **Direct calls (HTTP/gRPC)**: easy to understand and debug, results come back immediately, errors go back to the caller. But the caller must know every recipient, latencies add up, and each new recipient is a code change in the caller.
- **Pub/sub**: adding a consumer needs no change to the producer, and a slow or dead consumer doesn't drag the producer down. But nobody "answers", a business flow is harder to trace, and data across services is only eventually consistent (it matches after a delay).
- Call directly when the caller **needs the result to continue** (check stock before accepting an order). Use pub/sub when the caller is only **announcing something that happened**.
:::

## 5. Problem 04: a traffic spike takes the database down

**Key idea:** put a queue in front of the database as a buffer: the queue absorbs the peak, and workers drain it at the rate the database can sustain, with no data loss.

**Context.** Events from IoT devices or user behaviour (clicks, views) are written straight to the database. Normally that's 2,000 writes/s; at peak or during a campaign it hits 30,000 writes/s. The database handles about 8,000, the connection pool runs out and it falls over, taking unrelated features that share the database with it.

**Two ways out:**

1. **Rate limiting**: reject requests above a threshold. It protects the database but **loses data** or forces clients to retry.
2. **A message queue as a buffer (load levelling)**: devices write to the queue, and a pool of workers reads from it and writes to the database.

```mermaid
flowchart LR
  D1[IoT devices] --> Q[(Queue / topic)]
  D2[Mobile app] --> Q
  D3[Web tracking] --> Q
  Q -->|steady rate, batched writes| W[Workers]
  W --> DB[(Database)]
```

**Benefit 4: reliability.** The database sees a flat load instead of a spike, like a reservoir that holds back a flood and releases it slowly. Workers also write in batches (500 rows per `INSERT`), far cheaper than 500 single-row writes.

::::deep[Rate limiting or a queue, and sizing the queue for a peak]
:::tradeoff[Rate limiting vs a queue as a buffer when traffic exceeds capacity]{level=mid}
- **Rate limiting** fits when the excess can be dropped (reads, abused public APIs) or when the client needs to know immediately that it was refused (HTTP 429). Simple, no new infrastructure, but requests are lost or delayed.
- **A queue** fits when the data must be kept and late processing is acceptable (event tracking, IoT, logs, email). No data loss, but you run a broker, results arrive later, and the queue must hold the whole peak.
- Usually you combine both. Size it: a 30,000/s peak lasting 10 minutes drained at 8,000/s needs room for about (30,000 − 8,000) × 600 ≈ 13 million messages, and roughly another 27 minutes to drain.
:::
::::

## 6. Message brokers: definition, benefits and costs

**Key idea:** a broker is software in the middle that accepts and delivers messages. It trades four benefits for complexity, latency and operational cost.

| Benefit | Cost |
| --- | --- |
| Asynchronous, faster APIs | **Complexity**: one more system, more failure paths |
| Decoupling, fault isolation | Higher end-to-end **latency**, no immediate result |
| Scaling via fan-out and consumer groups | **Operational overhead**: clusters, monitoring, upgrades, security |
| Load levelling, database protection | Infrastructure and training **cost** |

In production you also pay for:

- **Eventual consistency**: data across services only matches after a delay.
- **Duplicates**: most brokers deliver at-least-once. Consumers must be **idempotent**: processing the same message again doesn't change the result.
- **Ordering** only holds within a partition, or a queue with a single consumer.
- **Harder debugging**: you need correlation ids and distributed tracing.
- **Poison messages** (messages that keep failing) need a dead letter queue (DLQ), a separate queue for failed messages.

:::pitfall[Writing to the database and then publishing is a dual write that can diverge]{level=senior}
`orderRepository.save(order); kafkaTemplate.send("orders", event);` has two failure modes, because there's no shared transaction between the database and the broker:

- The DB commit succeeds but the publish fails: other services never learn the order exists.
- You publish first and the DB transaction rolls back: other services learn about an order that doesn't exist.

The standard fix is the **transactional outbox**: write the event into an `outbox` table in the same transaction as the business data. A relay (a poller, or CDC such as Debezium reading the binlog/WAL) pushes it to the broker. Consumers still need to be idempotent because the relay is at-least-once. Why emitting first or wrapping both in a transaction still breaks, and outbox with Debezium: [dual write, exactly-once and ordering](/en/posts/kafka-dual-write-exactly-once-va-thu-tu). The outbox only fixes the dual write inside one service; a transaction across services needs a saga ([distributed transactions](/en/posts/distributed-transaction-saga-2pc-outbox)).
:::

::::deep[Two more design mistakes: a distributed monolith and publishing inside a transaction]
:::pitfall[A distributed monolith over a message bus]{level=senior}
A system where service A publishes a command and then **waits** for service B's reply on another topic, while B waits on C, is just as coupled as HTTP — only slower and harder to debug.

The signs: deploying one service means deploying another with it, one topic going down stops everything, and messages are full of fields only one consumer understands.

A broker doesn't create decoupling by itself; sound service boundaries and messages that describe **business facts** do. Post 4 of this series dissects exactly such a request-reply-over-Kafka design.
:::

The opposite mistake is just as common: putting the publish or an HTTP call **inside** the `@Transactional` method "to be safe". The transaction waits on the network while holding its locks. How to spot this kind of stalled transaction (`idle in transaction`, `Sleep` in the processlist) and fix it is in [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim).
::::

## 7. How an event differs from a response

**Key idea:** a response is an answer for exactly one party and can change over time; an event is something that happened — immutable, valuable to many parties, and replayable.

| | Response | Event |
| --- | --- | --- |
| Sent to | Exactly the client that made the request | Anyone interested; the sender doesn't know who |
| Content | Can vary over time (current balance) | **Immutable**: something that happened and can't be changed |
| Value | To one party | A business fact valuable to several services |
| Communication | Synchronous | Asynchronous |

"The balance is 1,200,000" is a response; ask later and you get another number. "At 09:15 on 18 Nov account 42 topped up 200,000" is an event, true forever. Being immutable, events can be kept for a long time and **replayed** to rebuild state or reprocess after a bug fix.

**An event is not a command** (post 4 relies on this distinction):

- **Event** ("OrderPlaced"): past tense; the sender doesn't care who handles it.
- **Command** ("ReserveStock"): an instruction to a specific party that expects an outcome.

Putting commands on a shared event topic is a design smell worth questioning. A common anti-pattern that comes from mixing the two up: using a broker as a synchronous call — send a command and hold the HTTP request open waiting for a reply.

[Case study: a synchronous fraud check over Kafka and Redis](/en/posts/kafka-request-reply-case-study) reviews such a design: a servlet thread waiting up to 5 minutes, a timeout that turns into an empty HTTP 200, commands and events on one topic. It compares the alternatives and concludes when request-reply over Kafka is still acceptable.

::::deep[Event streaming, the parts of Kafka and share groups in Kafka 4.x]
Kafka describes itself as a **distributed event streaming platform**, not just a message broker. An **event streaming** platform has to handle three things: getting events in and out, **storing** them durably according to retention, and preserving **order**.

*Streaming* (moving a flow of events) is not *stream processing* (computing over it, as Kafka Streams or Flink do).

Kafka was built at LinkedIn and open-sourced in 2011. Around its storage core sit Kafka Connect (data integration), Kafka Streams/ksqlDB (stream processing) and five API families: Producer, Consumer, Streams, Connect and Admin.

:::til[Kafka 4.x adds "share groups": queue-style consumption on Kafka topics]{level=senior}
A classic consumer group assigns each partition to exactly one consumer, so parallelism is capped by the partition count and there's no per-message ack.

KIP-932, "Queues for Kafka", adds **share groups**: many consumers can read the same partition, and each record is individually acknowledged, released or rejected, with a delivery count. It was early access in Kafka 4.0 and preview in 4.1; check its status in the version you run before using it in production.
:::
::::

## 8. In what order should you evaluate a broker

**Key idea:** don't start with "which one is fastest?". Filter by delivery guarantee and functionality, and only then measure performance on your own workload.

1. **Delivery guarantee**: at-most-once (may lose), at-least-once (may duplicate), exactly-once (usually only within a narrow scope). If a broker can't meet the guarantee the business needs, its speed is irrelevant.
2. **Functionality**: flexible routing, delayed messages, priority, replay, ordering, long retention, multi-tenancy, transactions.
3. **Performance**: throughput and latency, measured **on your own workload**.
4. **Scalability**: adding nodes, adding partitions, limits on topic/queue counts.
5. **Ecosystem**: clients for your team's languages, connectors, monitoring tools, managed offerings, people who know how to run it.

:::tradeoff[Why delivery guarantees and features come before performance]{level=mid}
Performance is usually something you can buy more of: more nodes, more partitions, tuning. Delivery guarantees and features are architectural properties you can't buy later.

- Redis Pub/Sub is extremely fast, but an offline consumer loses messages, so it's unusable for payment events.
- Conversely, a logging pipeline at a million events per second can tolerate losing a few events but not a broker that tops out at 20,000/s.

So filter by guarantees and features first, then benchmark the survivors on your real workload.
:::

The six options in summary (details in the subsections below):

| Broker | Delivery guarantee | Strengths | Good fit |
| --- | --- | --- | --- |
| Database table | exactly-once within a transaction | Consistent with business data, no new infra | Internal jobs, outbox, moderate load |
| Redis Streams | at-least-once | Low latency, already deployed | Lightweight queues, short-lived data |
| RabbitMQ | at-least-once | Routing, delays, priority, RPC | Task queues, business workflows |
| NATS (JetStream) | at-most-once (core) / at-least-once | Lightweight, low latency, subject routing | Service messaging, edge/IoT |
| Pulsar | at-least-once, with transactions | Multi-tenancy, queue + stream, geo | Multi-tenant platforms |
| Kafka | at-least-once, exactly-once within Kafka | Throughput, retention, replay, ecosystem | Event streaming, data pipelines, CDC |

### 8.1. A database as a queue

Use a table as the queue: producers `INSERT` a `NEW` row, a worker takes it, flips it to `IN_PROCESSING`, and marks it `DONE` when finished.

- **Pros**: no new system to run, and **consistency**: the business data and the job are written in **the same transaction**, so there's no dual write. This is exactly the idea behind the outbox.
- **Cons**: the database becomes the bottleneck; error handling (a worker dying mid-job, retries, backoff) is yours to build; you lack fan-out, retention and consumer groups.

The trap with several workers: two of them running `SELECT ... WHERE status = 'NEW' LIMIT 1` will grab the same order. The fix is to let the database lock rows and **skip rows that are already locked** with `FOR UPDATE SKIP LOCKED` (PostgreSQL 9.5+, MySQL 8.0+). The claim query commits immediately; the work happens **after** the commit, without holding locks.

::::deep[Case study of a drinks queue: the order_queue table, SKIP LOCKED and leases]
The course cites a conference paper (IEOM 2021) describing a Starbucks-style ordering system that uses a table as its queue, one row per order with `order_no`, `status` and `updated_at`:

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

- **Pros**: often already there as a cache, very low latency (sub-millisecond), simple API.
- **Cons**: durability depends on persistence (RDB/AOF); failover can lose recent writes (async replication); RAM is expensive; few broker features.

Redis offers three mechanisms you can use as a broker: **List** and **Pub/Sub** are at-most-once, **Streams** is at-least-once and the closest to Kafka.

:::pitfall[Redis Pub/Sub is not a message queue]{level=mid}
Redis Pub/Sub only delivers to subscribers that are **connected** at the moment of publishing. A restart, a deploy or a few seconds of network trouble and the messages from that window are gone for good — no log, no retry.

It's fine for notifications you can afford to lose (local cache invalidation, live UI updates). If you need at-least-once in Redis, use Streams with consumer groups and `XACK`, and still enable AOF if you can't afford to lose data on a Redis restart.
:::

::::deep[Redis's three mechanisms: List, Pub/Sub and Streams]
| Mechanism | Guarantee | Notes |
| --- | --- | --- |
| **List** (`LPUSH` + `BRPOP`) | at-most-once | A worker that pops and then crashes loses the message. The "reliable queue" pattern with `LMOVE`/`BLMOVE` into an in-progress list, removed on completion, gets you at-least-once, but you must clean up the in-progress list yourself. |
| **Pub/Sub** | at-most-once | Fire-and-forget: a subscriber not connected at publish time never gets it. Nothing is stored. |
| **Streams** (`XADD`, `XREADGROUP`, `XACK`) | at-least-once | Consumer groups, a pending entries list (PEL), `XAUTOCLAIM` to take over a dead consumer's messages. The closest thing to Kafka inside Redis. |

When to pick a list, a stream or a real broker for a given job, plus the reliable-queue pattern and a ZSET delay queue (and the read-then-delete bug that processes jobs twice), is in [Redis: choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te).
::::

### 8.3. RabbitMQ

- **Pros**: flexible routing through exchanges (direct, topic, fanout, headers); at-least-once with publisher confirms and consumer acks; delayed messages (plugin), priority queues, request-reply (`reply_to` + `correlation_id`); low latency; clients for every language (AMQP).
- **Cons (per the slides)**: messages are deleted on ack, so no replay; medium throughput; resource-hungry with long queues; a small streaming ecosystem.
- **Update**: since 3.9 (2021) there are **RabbitMQ Streams**, a log-style queue that isn't consumed destructively and can be re-read from an offset. "No replay" only applies to classic and quorum queues. RabbitMQ 4.0 removed classic mirrored queues; for replication use **quorum queues** (Raft).

Choosing Kafka or RabbitMQ for backend-to-backend messaging, plus the ways to push realtime data to clients: [Communication in system design, part 2](/en/posts/giao-tiep-realtime-va-message-broker).

### 8.4. NATS

- **Pros (per the slides)**: high raw performance, subject-based routing (`orders.*`), a single small binary, little to operate.
- **Cons (per the slides)**: queue groups distribute randomly, so ordering is lost; at-most-once.
- **Update**: at-most-once only describes **core NATS**. Since 2.2 (2021), **JetStream** adds durable storage, replication, acks, replay, at-least-once and dedupe by message id. "Faster than Kafka" usually compares core NATS (nothing on disk) with Kafka (a replicated log), which isn't fair.

### 8.5. Pulsar

- **Pros**: the same topic/partition model as Kafka, but stateless brokers are separated from BookKeeper storage, so adding brokers doesn't move data. It supports both queueing (shared subscriptions, per-message acks) and streaming, multi-tenancy, geo-replication and tiered storage.
- **Cons**: heavy to operate (brokers + BookKeeper + a metadata store), a smaller ecosystem than Kafka.
- **Note**: the slides rate its performance "below Kafka"; that's contested and depends on who ran the benchmark. Kafka has tiered storage now too (KIP-405, GA since 3.9).

### 8.6. Kafka

Kafka is a distributed log: messages are appended to partitions and kept according to retention (days, weeks, or forever with log compaction) rather than deleted on read. Each consumer group tracks its own offsets (how far it has read). Kafka is popular but **not a silver bullet**.

- **You get**: very high throughput, replay, many independent consumer groups, per-partition ordering, the largest ecosystem (Connect, Streams, Schema Registry, many managed services).
- **You give up**: latency isn't the lowest; no rich routing, delayed messages or priority out of the box; consumer parallelism is capped by the partition count; running a cluster isn't trivial (although KRaft in Kafka 4.0 finally removed ZooKeeper).

An example of Kafka as the intake for 333K heartbeats/s, with each worker keeping timers per partition: [liveness case study for 1 million IoT devices](/en/posts/thiet-ke-he-thong-liveness-heartbeat).

:::pitfall[Someone else's benchmark doesn't answer your question]{level=mid}
Vendor benchmarks pick message sizes, partition counts, `acks` levels, fsync settings and hardware that flatter their product. "NATS is faster than Kafka" or "Pulsar is slower than Kafka" can each be true or false depending on how you measure.

Write your own benchmark: your real message sizes, the guarantee you actually need (e.g. `acks=all`, replication factor 3), p99 latency rather than just average throughput, long enough runs to get past the page cache, and include a node failure.
:::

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

- Name the four problems of request-response and the benefit a broker brings for each.
- Explain why `save()` then `send()` can diverge, and how the outbox fixes it.
- Tell an event, a command and a response apart with one example.
- State the five broker-selection criteria in order, and why performance isn't first.
- Know when a database table with `SKIP LOCKED` is enough, and when to move to a broker.

## Interview questions

### Junior

:::interview[What is a message broker and what problems does it solve?]{level=junior}
**An intermediary that accepts messages from producers and delivers them to consumers, so services don't call each other directly.**

It solves four problems of request-response: waiting (async), knowing each other and failing together (decoupling), changing the sender for each new receiver (fan-out), and traffic spikes (load levelling).
:::

:::interview[How does a queue (point-to-point) differ from pub/sub?]{level=junior}
**Queue: each message is processed by only one consumer. Pub/sub: every subscriber group gets every message.**

In a queue, consumers share the work. Kafka combines both: different consumer groups are pub/sub, consumers within one group are a queue.
:::

:::interview[What's the difference between push and pull?]{level=junior}
**Push: the broker actively sends messages to consumers. Pull: consumers ask the broker for messages.**

RabbitMQ pushes, with `prefetch` to cap unacked messages. Kafka pulls (`poll`). Pull lets consumers control their own pace and batch naturally without being overwhelmed when slow. Push gives lower latency under light load but needs a backpressure mechanism (telling the sender to slow down).
:::

:::interview[What do at-most-once, at-least-once and exactly-once mean?]{level=junior}
**At-most-once: may be lost, never duplicated. At-least-once: never lost, may be duplicated. Exactly-once: each message takes effect exactly once.**

- At-most-once: ack first, then process.
- At-least-once: process, then ack; a crash in between means redelivery.
- Exactly-once: in practice you only get it within a narrow scope (such as Kafka's read-process-write transactions) or by combining at-least-once with an idempotent consumer.
:::

### Mid

:::interview[How does an event differ from a command and a response?]{level=mid}
**An event is something that happened, immutable, for whoever is interested. A command is an instruction to a specific party. A response is the answer for exactly the party that asked.**

A response is synchronous and its value can change over time. An event is named in the past tense (`OrderPlaced`), valuable to several services, and the publisher doesn't care who handles it. A command (`ReserveStock`) usually expects an outcome.

Keeping them apart shapes topic design: events can fan out freely, while a command usually goes one way to the single service that owns it.
:::

:::interview[What criteria do you use to choose a message broker, and in what order?]{level=mid}
**Delivery guarantee → functionality → performance → scalability → ecosystem. Performance can be bought; guarantees and features can't.**

- Delivery guarantee: can the business tolerate loss, or duplicates.
- Functionality: routing, delays, priority, replay, ordering, retention.
- Performance: measured on my own workload — a vendor's benchmark is no substitute.
- Finally scalability, the ecosystem and my team's ability to operate it.
:::

:::interview[When would you use a database as a queue instead of a broker?]{level=mid}
**With moderate load, one worker pool, and a need for consistency with business data.**

Moderate load means hundreds to a few thousand jobs/s. Writing the order and the job in one transaction removes the dual write. Use `FOR UPDATE SKIP LOCKED`, a `locked_until` lease to recover jobs from dead workers, and a partial index on waiting rows. Move to a broker when you need fan-out, replay, or the load strains the database.
:::

### Senior

:::interview[How do you publish an event after a database write without them diverging?]{level=senior}
**Use a transactional outbox: write the event into an outbox table in the same transaction as the business data, and have a relay push it to the broker.**

There's no shared transaction between the DB and the broker, so `save()` followed by `send()` is a dual write where one side can succeed and the other fail. The relay is a poller using `SKIP LOCKED`, or CDC such as Debezium reading the WAL/binlog; it pushes to the broker and marks the event sent.

The relay is at-least-once, so consumers must be idempotent (a processed-message table keyed by event id, or upserts on a business key). Ordering holds if the relay publishes in order and keys messages by aggregate.
:::

:::interview[What do you pay for adding a message broker to a system?]{level=senior}
**You pay with eventual consistency, duplicates, limited ordering and operational complexity.**

- Eventual consistency the business must accept.
- Duplicates, so consumers must be idempotent.
- Ordering only within a partition.
- Poison messages that need a DLQ.
- Message schemas that become versioned APIs.
- Debugging that needs tracing, and consumer lag to monitor.

Get the design wrong and you have a distributed monolith over a message bus.
:::

:::interview[How do RabbitMQ and Kafka differ at their core?]{level=senior}
**RabbitMQ is a smart broker with simple consumers; Kafka is a distributed log with a simple broker and smart clients.**

- RabbitMQ (classic and quorum queues): routes through exchanges, pushes messages, deletes them on ack and tracks per-message state. It shines at routing, priority, delays and task queues.
- Kafka: messages are appended and kept per retention; consumers own their offsets and pull. It shines at throughput, replay and many independent consumer groups.

RabbitMQ Streams and Kafka share groups are bringing them closer, but their default models are still different.
:::

## Useful phrases for interviews

- "Request-response couples latency and availability: the chain is only as fast as its sum and only as reliable as its product."
- "I'd publish an event rather than call each downstream service, so adding a consumer doesn't touch the producer."
- "The queue acts as a buffer for load levelling; the database sees a flat line instead of a spike."
- "When I choose a broker, I start with the delivery guarantee and the features we need, and only then benchmark performance on our own workload."
- "Because delivery is at-least-once, every consumer has to be idempotent."
- "To avoid a dual write, I'd use a transactional outbox and relay the events with CDC."
- "At this scale a table with `SKIP LOCKED` is enough; I wouldn't introduce a Kafka cluster for two thousand jobs a day."
- "Decoupling addresses isn't decoupling data — the message schema is still a contract we have to version."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
