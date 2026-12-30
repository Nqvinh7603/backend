---
title: "Kafka or RabbitMQ: choose by the job you need done"
description: "A team has three jobs: tell 5 services an order was paid, send 200,000 emails a day, remind customers to pay after 30 minutes. Going through them one by one shows when Kafka fits, when RabbitMQ saves you work, and when you don't need a broker yet."
date: 2026-12-05
area: messaging
level: mid
access: free
kind: concept
series: backend-advanced
tags: [kafka, rabbitmq, message-broker, broker-selection, event-streaming]
---

:::summary
First ask whether anyone needs to read old messages again. If so, use Kafka: it keeps messages for a set time and each group reads at its own pace. If each message is a job that is done once, with its own retries or a delay, RabbitMQ saves you a lot of work. With a small load and PostgreSQL already there, a table is enough.
:::

::::sheet
### Remember
- Kafka keeps messages until retention ends, and any group can read them again.
- RabbitMQ deletes a message once the consumer acks it.
- Kafka has no delayed delivery, priorities or pattern routing.
- Classic and quorum queues can't be read again; RabbitMQ Streams can.
### Interview points
- The core difference? → Kafka keeps a log by retention, RabbitMQ deletes messages after the ack.
- A new service needs the last 7 days of data? → Kafka, because it can read from an old offset.
- A payment reminder after 30 minutes? → A job that scans the orders table, or RabbitMQ (built in since 4.4, TTL + DLX before).
### Common mistakes
- Choosing Kafka because it's "faster" when the load is 50 messages a second.
- Using Kafka as a task queue, then building retry topics because it can't delay delivery.
- Saying RabbitMQ isn't durable despite quorum queues and publisher confirms.
::::

The team has three things to build this quarter: tell 5 services about `OrderPaid`, send 200,000 emails a day, and remind customers who haven't paid after 30 minutes. The Kafka or RabbitMQ meeting is into its second hour. Speed doesn't decide it: 200,000 emails squeezed into one hour is about 56 messages a second, while RabbitMQ handles tens of thousands and Kafka hundreds of thousands.

## Use Kafka when several services need to re-read events

**Choose Kafka when a service added later still needs events that happened before it existed.**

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

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Messages live in | One shared log | A separate queue per service |
| Deleted when | Retention is over (7 days by default) | The service finishes and says so (an ack) |
| A new service gets | Everything from the oldest stored message | Messages from the moment its queue is connected |

Each service is a consumer group and remembers how far it has read with a number called the offset. That is why a loyalty service that arrives late can still count last week's orders.

- Kafka only keeps order within a partition, so [use the order id as the key](https://steelreed.com/en/interview/messaging-kafka/kafka-message-key-partitioning/).
- Copying database changes elsewhere (CDC) also tends to run on Kafka because it can be read again.
- If you already run RabbitMQ and only one place needs replay, look at RabbitMQ Streams first.

## Use RabbitMQ when each message needs its own retry

**Choose RabbitMQ when each message is a job you finish and forget, and one failure must not hold up the jobs behind it.**

| You need | RabbitMQ | Kafka |
| --- | --- | --- |
| Retrying one failed email | Each message is acked on its own | A group only stores an offset, so you add retry topics. Share groups (production-ready since 4.2) can ack each message |
| Spacing out retries | Quorum queues since 4.3 | Can't be scheduled |
| Too many failures | Goes to a dead letter exchange (DLX) for a person to look at | The consumer moves it to a separate topic; `@RetryableTopic` in Spring Kafka does this for you |
| Priorities, routing by pattern | Priorities, [topic exchanges](https://steelreed.com/en/posts/rabbitmq-exchange-queue-routing/) | Not available |

If someone says RabbitMQ loses messages, ask whether they used quorum queues and publisher confirms. With those two it is durable enough for this job.

## Schedule messages with RabbitMQ or a table-scanning job

**Kafka has no delayed delivery. For payment reminders, a job scanning the orders table every minute is often simpler than either broker.**

| RabbitMQ | How to schedule |
| --- | --- |
| Since 4.4 (October 2026) | Send to a quorum queue with an `x-opt-delivery-time` header |
| Older versions | Wait in a queue nobody reads, TTL 30 minutes, then go through a DLX to the real queue |
| Delayed message exchange plugin | Unmaintained since September 2026, keep it out of new systems |

If the customer pays at minute 29, the scheduled message still arrives, so the consumer has to check the order before it sends a reminder.

## Use a PostgreSQL table with SKIP LOCKED for small loads

**With around 2,000 background jobs a day and PostgreSQL already there, one table is enough and you don't need a broker yet.**

Workers pick jobs with [`FOR UPDATE SKIP LOCKED`](https://steelreed.com/en/interview/transactions/select-for-update-skip-locked/). The job is written in the same transaction as the order, so you never have an order saved and its message missing.

```mermaid
flowchart TD
  A{"Need to re-read old events, or many independent readers?"} -->|"yes"| K["Kafka"]
  A -->|"no"| B{"Need routing, delays, priorities, do-once jobs?"}
  B -->|"yes"| R["RabbitMQ"]
  B -->|"no, a few thousand jobs/day"| D["DB table + SKIP LOCKED"]
```

The team from the beginning uses Kafka for `OrderPaid`, RabbitMQ for email and a table scan for reminders. If nobody can operate both brokers, keep one and build what it lacks, or pay for a managed version.

## Exercises

### Exercise 1: Review a design that uses Kafka for all three jobs

You ask an AI for a design and get: "Use Kafka for everything. If an email fails, the consumer calls `Thread.sleep(60_000)` and retries. Payment reminders: write to a `reminders` topic; the consumer reads, and if 30 minutes haven't passed, it `seek`s back." What breaks when this runs for real, and what would you change?

::::deep[Solution to Exercise 1]
Sleeping for 60 seconds stops the whole partition, and every email behind it waits. A few failures in a row go past `max.poll.interval.ms` (5 minutes by default), so the consumer is removed from the group and triggers a rebalance.

Seeking back until 30 minutes have passed means reading the same message over and over. It burns CPU and still blocks the other messages in that partition.

The fix: keep Kafka for `OrderPaid`. Move email to RabbitMQ, where a failed one waits a while before its retry and goes to a DLX after too many. Leave reminders to a job that scans the orders table, or to RabbitMQ's delayed messages. If you can only keep one broker, use Kafka with non-blocking retry topics (Spring Kafka's `@RetryableTopic`), and still leave reminders to the table scan.
::::

## Useful phrases for interviews

- "The core difference is a log kept by retention versus a queue that deletes on ack."
- "I start from semantics: do consumers need to replay, or is each job done once?"
- "Kafka has no delayed delivery, so payment reminders go through RabbitMQ or a scheduled table scan."
- "Ordering in Kafka is per partition, so I pick the key that defines the order I need."
- "At two thousand jobs a day I'd keep it in PostgreSQL with SKIP LOCKED instead of adding a broker."
- "Running both is fine: Kafka for business events, RabbitMQ for the task queue."
