---
title: "Message brokers: four problems with request-response and how to choose a broker"
description: "Why you need a message broker: four problems synchronous calls can't solve, what it costs you, how an event differs from a response, and how to choose between a database-as-queue, Redis, RabbitMQ, NATS, Pulsar and Kafka."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [message-broker, async-messaging, pub-sub, load-leveling, skip-locked, rabbitmq]
---

> **Kafka and message brokers** series: **1. Message brokers: four problems with request-response and how to choose a broker** · [2. Why Kafka is fast and durable: the log, zero-copy, batching and replication](/en/posts/kafka-vi-sao-nhanh-va-ben) · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
```mermaid
flowchart TB
  A["Order service"] -->|"publish OrderCreated"| X[("Broker")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|"new consumer, producer unchanged"| E["Loyalty"]
```

- Request-response: latency is the **sum** of calls, availability the **product**: three 99.9% services give ~99.7%.
- A broker solves four problems: waiting on each other, failing together, adding receivers, traffic spikes.
- The price: eventual consistency, duplicate messages (idempotent consumers), ordering only within a partition, harder debugging.
- Choose a broker by **delivery guarantee → features → performance → scaling → ecosystem**.
- Trap number one: `save()` then `send()` is a dual write and the two can diverge; use a transactional outbox.

**Read on if:** one order has to notify five systems, or a promotion takes your database down.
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

## 1. The problem

Creating an order calls Inventory, Notification and Analytics over HTTP in turn: when Analytics is down, nobody can order. During a sale, tracking events hit 30,000 writes/second against a database that handles 8,000, and it falls over.

## 2. Key idea

A synchronous call is a phone call: both sides must be free at once. A **message broker** is a post office: the sender drops the letter and leaves, the receiver picks it up when ready.

| Request-response problem | How a broker solves it |
| --- | --- |
| One message to many services, waiting on each | Send **once** to a topic and move on (**asynchronous**) |
| Must know each other; one slow side drags the other (**cascading failure**) | Producers and consumers only know the broker (**decoupling**); a dead consumer's messages wait |
| Adding a receiver means changing the producer | Add a **consumer group** that subscribes (**fan-out**) |
| Traffic spikes crash the DB | The queue absorbs the peak, workers drain at the DB's pace in batches (**load levelling**) |

**The price:** data matches after a delay (**eventual consistency**); a message may arrive twice, so consumers must be **idempotent**; ordering holds only within a partition; messages that always fail need a **dead letter queue**.

The message schema is an API: changing `amount` from a number to a string breaks every consumer.

### 2.1 Which broker?

Filter by **delivery guarantee** and **features** first; performance can be bought (nodes, partitions), delivery guarantees are architectural properties.

| Broker | Use when | Don't use when |
| --- | --- | --- |
| **Database table** + `SKIP LOCKED` | internal jobs, outbox, a few thousand jobs/day; same transaction as the data | tens of thousands of messages/second |
| **Redis Streams** | light, short-lived queues, Redis already there | you can't lose writes on failover |
| **RabbitMQ** | task queues, routing, priority, delay | long replay (classic/quorum queues) |
| **Kafka** | event streaming, many teams, replay by offset, CDC | you need priority, delay, complex routing |
| Redis **Pub/Sub** | cache invalidation, realtime UI updates | anything that mustn't be lost: an offline subscriber misses it forever |

## 3. In Java

```java
// Wrong: dual write. If send fails after commit, nobody learns the order exists.
@Transactional
public void placeOrder(Order order) {
    orders.save(order);
    kafka.send("orders", new OrderPlaced(order.id(), order.total()));
}

// Right: transactional outbox. The event is written in the same transaction as the order.
@Transactional
public void placeOrderWithOutbox(Order order) {
    orders.save(order);
    outbox.save(new OutboxEvent("orders", order.id().toString(),
            json(new OrderPlaced(order.id(), order.total()))));
}
// A relay (a poller, or Debezium reading WAL/binlog) pushes the outbox to the broker: at-least-once.
// Consumers store processed event ids (UNIQUE) to skip duplicates.
```

A database table as a queue: use `FOR UPDATE SKIP LOCKED` so two workers never take the same job.

::::deep[Using the database as a queue properly, and the distributed monolith]
```sql
WITH next AS (
  SELECT id FROM order_queue
  WHERE status = 'NEW' AND available_at <= now()
  ORDER BY id LIMIT 5
  FOR UPDATE SKIP LOCKED
)
UPDATE order_queue q
SET status = 'IN_PROCESSING', attempts = q.attempts + 1, locked_until = now() + interval '5 minutes'
FROM next WHERE q.id = next.id
RETURNING q.order_no, q.payload;
```

- Don't keep the transaction open while calling an external API for 30 seconds: each worker holds a connection and the pool drains. Transaction 1 marks `IN_PROCESSING` + lease and commits; do the work; transaction 2 marks `DONE`. A cleanup job returns expired leases to `NEW`, and after 5 attempts to `FAILED`.
- **A distributed monolith over a message bus**: A publishes a command and **waits** for B's reply on another topic, and B waits on C. It's as coupled as HTTP, just slower and harder to debug. A broker doesn't create decoupling by itself; correct service boundaries do.
- **Queue capacity**: a 30,000/second peak for 10 minutes with workers draining 8,000/second needs room for ~13 million messages and ~27 more minutes to drain.
::::

## 4. Working with AI

**Delegate to AI:** producer/consumer code, the outbox table and relay, tests where a consumer receives duplicates.

**Check yourself:**

- [ ] No `save()` followed by `send()` in one method without an outbox.
- [ ] Consumers are idempotent: a processed-event-id table or upsert on a business key.
- [ ] No publish or HTTP call inside a long `@Transactional`.
- [ ] There's a DLQ and a retry limit.

## 5. Exercises

### Exercise 1: Pick a broker for three systems

(a) A small shop, one Spring Boot + PostgreSQL, emailing after each order, 2,000 orders/day. (b) Behaviour tracking at 200,000 events/second, many teams, 7-day replay. (c) Background jobs with priority (VIP first) and a 15-minute delay. AI proposes Kafka for all three. What do you choose?

::::deep[Solution to Exercise 1]
- **(a) A database table** (outbox + `SKIP LOCKED`): writing the order and the email job in one transaction is the best guarantee you can get; 2,000 orders/day doesn't justify a cluster.
- **(b) Kafka**: throughput, 7-day retention for replay, many independent consumer groups, Kafka Connect into the warehouse.
- **(c) RabbitMQ**: priority queues and delays (plugin, or TTL + dead letter exchange). Kafka has neither built in; faking them adds needless complexity.
- "One broker for everything" is only right when the cost of running another system exceeds the cost of the wrong choice.
::::

### Exercise 2: Read the incident: an order without an email

Every day ~0.1% of orders get no confirmation email. Logs show a few `TimeoutException`s from `kafka.send` right after `orders.save`, inside a `@Transactional` method. Diagnose and fix.

::::deep[Solution to Exercise 2]
- **Diagnosis:** a dual write. `send` fails (or the failure is swallowed because it's asynchronous) after the order commits, so the event never reaches the broker. Conversely, if `send` succeeds and the transaction rolls back, there's an email for an order that doesn't exist.
- **Now:** a reconciliation job finds orders from the last 24 hours with no event and republishes them.
- **Root fix:** a transactional outbox; the email consumer is idempotent on `orderId` since the relay delivers at-least-once.
::::

## Summary

- Request-response: latencies add up, availabilities multiply.
- A broker gives asynchrony, decoupling, fan-out and load levelling.
- In return: eventual consistency, duplicates, ordering only within a partition.
- Choose by delivery guarantee and features before performance.
- Writing to the DB and publishing needs an outbox; Redis Pub/Sub isn't a queue.

Next: [Part 2: Why Kafka is fast and durable](/en/posts/kafka-vi-sao-nhanh-va-ben).

## Useful phrases for interviews

- "Request-response couples latency and availability: the chain is only as fast as its sum and only as reliable as its product."
- "I'd publish an event rather than call each downstream service, so adding a consumer doesn't touch the producer."
- "The queue acts as a buffer for load levelling; the database sees a flat line instead of a spike."
- "When I choose a broker, I start with the delivery guarantee and the features we need, and only then benchmark performance on our own workload."
- "Because delivery is at-least-once, every consumer has to be idempotent."
- "To avoid a dual write, I'd use a transactional outbox and relay the events with CDC."
- "At this scale a table with `SKIP LOCKED` is enough; I wouldn't introduce a Kafka cluster for two thousand jobs a day."
- "Decoupling addresses isn't decoupling data — the message schema is still a contract we have to version."
