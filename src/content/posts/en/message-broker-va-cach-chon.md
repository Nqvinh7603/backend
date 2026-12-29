---
title: "Message brokers: four problems with request-response and how to choose a broker"
description: "Creating an order calls three other services, and when the statistics one is down nobody can buy anything. How a message broker untangles that, what it costs you, and when a database table is already enough."
date: 2026-11-18
area: messaging
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [message-broker, async-messaging, pub-sub, load-leveling, skip-locked, rabbitmq]
---

> **Kafka and message brokers** series: **1. Message brokers: four problems with request-response and how to choose a broker** · [2. Why Kafka is fast and durable: the log, zero-copy, batching and replication](/en/posts/kafka-vi-sao-nhanh-va-ben) · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
When the order service calls other services one after another, it is as slow as all of them together and goes down with any of them. A broker lets the sender leave a message and move on, and the receiver handles it when it can. In return, a message may arrive late or arrive twice. For a few thousand jobs a day, a database table is usually enough.
:::

::::sheet
### Request-response adds latency and lowers availability
The caller waits for the response, so it slows down or fails with every service it calls. The chain's latency is the sum of the calls, and its availability is the product.

| Three services | Result for the chain |
| --- | --- |
| 99.9% available each | about 99.7% |
| 50 ms each | 150 ms wait |
| One is down | the whole chain fails |

### Four problems a message broker solves
The sender writes a message to the broker and carries on. The broker keeps it and delivers it to each receiver.

- The API works asynchronously and waits only a few ms.
- With **decoupling**, messages wait in the broker while a receiver is down.
- With **fan-out**, you add receivers without touching the producer.
- During a spike, the broker levels the load on the database.

### Pub/sub and consumer groups
The producer publishes an event to a topic, and any service that needs it subscribes. Each consumer group gets every message, while instances inside a group share the work.

```mermaid
flowchart TD
  A["Order service"] -->|OrderCreated| X[("Topic orders")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|new subscriber| E["Loyalty"]
```

### Handling duplicates, ordering, dual writes and poison messages
A broker adds complexity, delay and cost. An **event** already happened, so it can't change and can be replayed. A **command** is a request to one party.

| Problem | How to handle it |
| --- | --- |
| Duplicates (at-least-once) | idempotent consumers |
| Order holds only within a partition | pick a suitable key |
| `save()` succeeds, `send()` fails | transactional outbox |
| Poison messages (always fail) | dead letter queue |

### The order of criteria when choosing a message broker
Look at delivery guarantees and features first, because more hardware can't make up for them. Benchmark performance after that.

```mermaid
flowchart TD
  A["Delivery guarantee"] --> B["Features"]
  B --> C["Performance on your workload"]
  C --> D["Scalability"]
  D --> E["Ecosystem"]
```

### Remember
- Call directly when you need the result to continue.
- Use pub/sub when you only announce something that happened.
- Use a database table as a queue with `FOR UPDATE SKIP LOCKED`.
- Redis Pub/Sub loses messages when a consumer is offline.
### Interview points
- What does a broker solve? → Asynchronous work, decoupling, fan-out and load levelling.
- How does an event differ from a response? → It never changes, serves many parties and can be replayed.
- What's wrong with `save()` then `send()`? → It's a dual write; use a transactional outbox.
### Common mistakes
- Picking the "fastest" broker before checking delivery guarantees.
- Sending a command and holding the request for a reply, which is a distributed monolith.
- Forgetting that the message schema is still an API.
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

The method that creates an order calls Inventory, Notification and Analytics over HTTP, one after another, about 50 ms each. The customer waits 150 ms. One afternoon Analytics goes down, and the whole shop stops taking orders because of a service that counts things.

In a chain like this the times add up and the availabilities multiply. If each service is up 99.9% of the time, all three are up together only about 99.7% of it. Next month a Loyalty service wants to hear about new orders so it can award points, and you open the ordering code again to add a fourth call.

## Sending events through a message broker instead of chained HTTP calls

With an HTTP call, both sides have to be running at the same moment. A message broker is software in the middle that holds messages. The sender writes a message to the broker and gets on with other work, and the receiver reads it when ready.

```mermaid
flowchart TB
  A["Order service"] -->|"publish OrderCreated"| X[("Broker")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|"new consumer, producer unchanged"| E["Loyalty"]
```

The order service sends one `OrderCreated` message to a topic, which takes a few milliseconds, and answers the customer. Each service behind it is a consumer group and receives every message. When Analytics is down its messages wait in the broker, and it carries on reading once it is back. Loyalty arrives later and simply subscribes to the topic, without a single change in the ordering code.

Don't move everything over. The customer needs to know right away whether the card was declined, so leave that call synchronous. And don't send a command to the broker and then sit waiting for a reply on another topic. Both sides still have to be up at the same time, just as with HTTP, only now it is harder to debug.

## Putting a message broker in front of the database for write spikes

On a normal day, tracking events are written straight to the database. During a sale they reach 30,000 writes a second, the database can take 8,000, and it goes down.

With a broker in between, the messages queue up there while workers take messages out at the pace the database can handle and write them in batches. Work out the storage beforehand. There are 22,000 extra messages every second, so a ten-minute peak leaves about 13 million of them, and it takes another 27 minutes or so after the peak to write them all. Whoever reads the reports has to accept numbers that are half an hour old.

## Fixing dual writes with a transactional outbox

A broker brings new failures, and the first one sits in code that beginners often write. Saving the order and then sending a message means writing to two places (a dual write), and nothing guarantees that both succeed.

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

The second version is called a transactional outbox. The event sits in the database next to the order, and a separate process reads that table and sends it on. That process can send a message and die before marking it as sent, so it sends it again next time. Every consumer therefore has to cope with the same message arriving twice (be idempotent), usually by storing the ids it has processed.

Two more things are worth sorting out from day one. A message that keeps failing needs a separate place to go, called a dead letter queue, or it blocks the ones behind it. And the message format is an API: change `amount` from a number to a string and every consumer reading it breaks.

## Choosing a PostgreSQL table, RabbitMQ, Kafka or Redis as a queue

For a few thousand jobs a day with PostgreSQL already running, I keep the jobs in a table and use it as the queue. `FOR UPDATE SKIP LOCKED` stops two workers from taking the same row.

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

This runs in a short transaction that commits before the real work starts. If you keep the transaction open during an API call that takes 30 seconds, each worker holds a connection and the connection pool is soon exhausted. If a worker dies halfway, a cleanup job sees that `locked_until` has passed and puts the job back to `NEW`.

A table-based queue starts to slow down at tens of thousands of messages a second. At that point, if jobs are done once and need priorities or delays, choose RabbitMQ. If many teams read the same data and want to go back several days, choose Kafka. Redis Streams works for a light queue if you can live with losing a few messages during a failover. Redis Pub/Sub is only for things like clearing caches or refreshing a screen, because anyone who isn't connected at that moment misses the message for good. Choosing between Kafka and RabbitMQ has [its own post](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/).

## Exercises

### Exercise 1: Pick a broker for three systems

(a) A small shop with one Spring Boot app and PostgreSQL, sending an email after each order, 2,000 orders a day. (b) Behaviour tracking at 200,000 events a second, read by many teams, with 7 days of replay. (c) Background jobs where VIP customers go first and some run 15 minutes later. An AI proposes Kafka for all three. What do you choose?

::::deep[Solution to Exercise 1]
(a) A database table. The order and the email job are written in one transaction, which is as safe as it gets, and 2,000 orders a day doesn't justify running a cluster.

(b) Kafka. It handles this volume, keeps 7 days for replay, and each team is its own consumer group.

(c) RabbitMQ. It has priority queues, and quorum queues have built-in delayed delivery since version 4.4; older versions use a TTL with a dead letter exchange. Kafka has neither, and building them yourself is a lot of work for a worse result.

One broker for all three only makes sense when nobody can operate two systems. In that case, write down which parts you will have to build yourself.
::::

### Exercise 2: Find out why saved orders get no confirmation email

Every day about 0.1% of orders get no confirmation email. The logs show a few `TimeoutException`s from `kafka.send` right after `orders.save`, inside a `@Transactional` method. What is going on, and how do you fix it?

::::deep[Solution to Exercise 2]
It is a dual write. `send` is asynchronous, so its failure doesn't stop the method. The order still commits and the event never reaches the broker. The reverse happens too: `send` succeeds, the transaction rolls back, and a customer gets an email about an order that doesn't exist.

For now, write a job that finds orders from the last 24 hours with no event and sends them again. Then move to an outbox. Since an outbox can send duplicates, the email consumer has to check whether it has already handled that `orderId`.
::::

## Useful phrases for interviews

- "Request-response couples latency and availability: the chain is only as fast as its sum and only as reliable as its product."
- "I'd publish an event rather than call each downstream service, so adding a consumer doesn't touch the producer."
- "The queue acts as a buffer for load levelling; the database sees a flat line instead of a spike."
- "When I choose a broker, I start with the delivery guarantee and the features we need, and only then benchmark performance on our own workload."
- "Because delivery is at-least-once, every consumer has to be idempotent."
- "To avoid a dual write, I'd use a transactional outbox and relay the events with CDC."
- "At this scale a table with `SKIP LOCKED` is enough; I wouldn't introduce a Kafka cluster for two thousand jobs a day."
- "Even when services don't know each other's address, the message schema is still a contract we have to version."
