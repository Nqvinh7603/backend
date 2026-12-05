---
title: "Kafka or RabbitMQ: choosing by 8 real scenarios"
description: "Kafka vs RabbitMQ for Java backends: a replayable log or a queue that deletes on ack, a comparison of storage, routing, ordering, delays and scale, and 8 real scenarios with the choice and the reason."
date: 2026-12-05
area: messaging
level: mid
access: free
kind: concept
series: backend-advanced
tags: [kafka, rabbitmq, message-broker, broker-selection, event-streaming]
---

:::summary
```mermaid
flowchart TD
  A{"Need to re-read old events, or many independent readers?"} -->|"yes"| K["Kafka"]
  A -->|"no"| B{"Need routing, delays, priorities, do-once jobs?"}
  B -->|"yes"| R["RabbitMQ"]
  B -->|"no, a few thousand jobs/day"| D["DB table + SKIP LOCKED"]
```

- **Kafka** is a **log**: it keeps messages for a retention period, consumers track their own offsets, and you can **replay**.
- **RabbitMQ** is a **queue**: it routes through exchanges, pushes to consumers and **deletes on ack**.
- Choose by **semantics** first (replay or do-once), scale second.
- Ordering: Kafka per partition; RabbitMQ per queue with a single consumer.
- Many systems run **both**: Kafka for business events, RabbitMQ for task queues.

**Read on if:** your team is arguing Kafka vs RabbitMQ, or an interviewer asks "why not the other one".
:::

::::sheet
### Remember
- Kafka: a ledger that keeps everything; anyone can re-read it.
- RabbitMQ: a mailbox; take the letter out and it's gone.
- Kafka has no delays, priorities or pattern routing.
- RabbitMQ classic/quorum queues don't replay; Streams do.
### Interview points
- The core difference? → A log kept by retention vs a queue that deletes on ack.
- A new service needs the last 7 days of data? → Kafka, replay from an old offset.
- Send a payment reminder after 30 minutes? → RabbitMQ: TTL + DLX or the delayed exchange.
### Common mistakes
- Choosing Kafka because it's "faster" when the load is 50 msg/s.
- Using Kafka as a task queue with per-job retries: no delays, so you build retry topics yourself.
- Saying "RabbitMQ isn't durable": quorum queues + publisher confirms are durable.
::::

## 1. The problem

The team needs to broadcast `OrderPaid` to 5 services, send 200,000 emails a day with retries, and remind customers to pay after 30 minutes. One engineer wants "Kafka for everything", another wants RabbitMQ. The wrong choice means 6 months building features the other broker ships with.

## 2. Key idea

An easy picture: RabbitMQ is a **mailbox** (take the letter out and it's gone), Kafka is a **ledger** (written forever, anyone can re-read).

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Storage | log, kept by retention (7 days by default) | queue, deleted on ack |
| Delivery | consumer pulls, tracks its own offset | broker pushes, tracks acks |
| Replay | yes, rewind the offset | no (except RabbitMQ Streams) |
| Routing | topic, key → partition | exchanges: direct, topic, fanout, headers |
| Ordering | within one partition | within one queue, one consumer |
| Delays, priorities | none | TTL + DLX, priority queues |
| Per-message retry | build it yourself (retry topics) | nack + DLX |
| Throughput | hundreds of thousands of msg/s on a small cluster | tens of thousands of msg/s |

### 2.1 Eight real scenarios

| Scenario | Pick | Why |
| --- | --- | --- |
| `OrderPaid` to 5 services; adding one shouldn't touch the producer | **Kafka** | one consumer group per service, each reads independently |
| A new service must rebuild its data from the last 7 days of events | **Kafka** | replay from an old offset; a new queue only gets messages after it's bound |
| CDC from the database to search and analytics (Debezium) | **Kafka** | the Kafka Connect ecosystem, ordering by primary key |
| 200,000 emails a day, each retried on its own | **RabbitMQ** | a work queue, per-job acks, a DLX for failed emails |
| Remind the customer to pay after 30 minutes | **RabbitMQ** | TTL + DLX; Kafka has no delays |
| High-priority jobs (VIP customers) go first | **RabbitMQ** | priority queues |
| Route by `tenant.region.type` | **RabbitMQ** | topic exchanges match patterns |
| 2,000 jobs a day, PostgreSQL already in place | **Neither** | a table + `FOR UPDATE SKIP LOCKED`, in the same transaction as the data |

Watch the simulations: [Kafka: partitions, consumer groups and offsets](/en/architecture/kafka-consumer-group/) and [RabbitMQ: the exchange routes messages into queues](/en/architecture/rabbitmq-routing/).

## 3. In Java

The same event, received two ways in Spring:

```java
// Kafka: each group reads everything; a new group with earliest replays the retention window
@KafkaListener(topics = "orders", groupId = "loyalty",
               properties = "auto.offset.reset=earliest")
void loyalty(OrderPaid e) { points.add(e.customerId(), e.total()); }

// RabbitMQ: its own queue bound to the exchange; only gets messages sent after binding
@RabbitListener(bindings = @QueueBinding(
    value = @Queue("loyalty"), exchange = @Exchange(value = "orders", type = "topic"),
    key = "order.paid.#"))
void loyaltyRabbit(OrderPaid e) { points.add(e.customerId(), e.total()); }
```

Other languages: Go `franz-go` / `amqp091-go`; Node.js `kafkajs` / `amqplib`.

## 4. Working with AI

**Hand to AI:** listing the system's messaging needs as a table (replay? delays? priorities? msg/s?).

**Check the AI's choice:**

- [ ] The reasoning starts from semantics (replay or do-once), not "it's faster".
- [ ] There are real load numbers (msg/s, message size, retention needed).
- [ ] It says how delays and retries work on the chosen broker.
- [ ] It says whether the team can operate that broker (or use a managed one).

## 5. Exercises

### Exercise 1: Choose between two designs

The AI proposes: "Use Kafka for everything. If an email fails, the consumer calls `Thread.sleep(60_000)` and retries. Payment reminders: write to a `reminders` topic; the consumer reads, and if 30 minutes haven't passed, it `seek`s back." Evaluate it and propose a design.

::::deep[Solution to Exercise 1]
- `Thread.sleep(60s)` blocks the whole partition: every later email waits, and past `max.poll.interval.ms` the consumer is kicked and triggers a rebalance.
- Seeking back until 30 minutes pass is a busy re-read loop that burns CPU and blocks other messages on the same partition.
- **Proposal:** Kafka for `OrderPaid` (many services, replay needed). RabbitMQ for emails (work queue + DLX retry with backoff) and reminders (TTL + DLX). If you must keep one broker: Kafka with non-blocking retry topics (`@RetryableTopic`), and reminders via a scheduler that scans a DB table.
::::

## Summary

- Kafka is a replayable log; RabbitMQ is a queue that deletes on ack.
- Need replay or many independent readers: Kafka.
- Need routing, delays, priorities, per-job retry: RabbitMQ.
- Small load with a database already: a table + `SKIP LOCKED`.
- Running both is normal when each does its own job.

Read more: [RabbitMQ: exchanges, bindings, routing keys](/en/posts/rabbitmq-exchange-queue-routing).

## Useful phrases for interviews

- "The core difference is a log kept by retention versus a queue that deletes on ack."
- "I start from semantics: do consumers need to replay, or is each job done once?"
- "Kafka has no delayed delivery, so payment reminders go through RabbitMQ or a scheduled table scan."
- "Ordering in Kafka is per partition, so I pick the key that defines the order I need."
- "At two thousand jobs a day I'd keep it in PostgreSQL with SKIP LOCKED instead of adding a broker."
- "Running both is fine: Kafka for business events, RabbitMQ for the task queue."
