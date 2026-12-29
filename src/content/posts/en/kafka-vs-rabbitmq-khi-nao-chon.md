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

The team has three things to build this quarter. Tell 5 other services about `OrderPaid`. Send 200,000 emails a day, retrying only the ones that fail. Remind customers who still haven't paid 30 minutes after ordering. One engineer wants Kafka for all three, another wants RabbitMQ, and the meeting is into its second hour.

These meetings tend to drift into which one is faster. Do the division and 200,000 emails a day is just over 2 messages a second, and even squeezed into one hour it is about 56. RabbitMQ handles tens of thousands of messages a second, Kafka hundreds of thousands. Either has plenty to spare. Going through the jobs one by one helps more.

## Use Kafka when several services need to re-read events

Five services need to know that an order has been paid. A few months from now there will be a loyalty service too, and it will want last week's orders as well.

Kafka appends messages to a log. A message stays there until its retention time is over (7 days by default), no matter who has read it. Each service is a consumer group and remembers the position it has reached; that number is called the offset. The loyalty service arrives late and simply reads from the oldest message still stored.

With RabbitMQ, each service has its own queue, and every message is copied into each queue. When the service has done its work and says so (an ack), the message is deleted. Adding a service doesn't touch the sender here either, but the new queue only has messages from the moment it was connected.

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

Day to day the two behave alike. The difference is the first day: the top one can award points for the past 7 days, while the bottom one only counts orders that arrive after the queue is connected. So I would pick Kafka for this. Being able to read again is also why copying database changes to a search engine or an analytics store (CDC, usually with Debezium) tends to run on Kafka. Remember that Kafka only keeps order within a partition, so [use the order id as the key](https://steelreed.com/en/interview/messaging-kafka/kafka-message-key-partitioning/) to keep all events of one order together. If your team already runs RabbitMQ and only one place needs replay, look at RabbitMQ Streams first.

## Use RabbitMQ when each message needs its own retry

Nobody needs to read an email job again once it is sent. What you need is twenty workers taking jobs at the same time, and one bad address that doesn't hold up the thousands of emails behind it.

RabbitMQ fits this job because each message is acked on its own. If, say, email 41 fails, only that one goes back to the queue, and after too many failures it moves to a separate place where a person can look at it, called a dead letter exchange (DLX). Since version 4.3, quorum queues can also space out the retries for you. If VIP customers should go first, there are priorities, and for routes by a pattern such as `tenant.region.type` there are [topic exchanges](https://steelreed.com/en/posts/rabbitmq-exchange-queue-routing/).

With Kafka, more of the work is yours. A consumer group only stores the offset it has reached and can't mark message 41 separately, so people add extra topics just for retries. Share groups, production-ready since Kafka 4.2, do let you ack each message, but you still can't ask for a retry in 5 minutes.

If someone tells you RabbitMQ loses messages, ask whether they used quorum queues and publisher confirms. With those two it is durable enough for this job.

## Schedule messages with RabbitMQ or a table-scanning job

Kafka has no delayed delivery. With RabbitMQ it depends on the version. Since 4.4 (October 2026), you send to a quorum queue with an `x-opt-delivery-time` header, and consumers only receive the message at that time. On older versions, the message waits in a queue nobody reads, with a TTL of 30 minutes, and on expiry goes through a DLX to the real queue. Many older articles tell you to install the delayed message exchange plugin; it stopped being maintained in September 2026, so keep it out of new systems.

Before building it, think about the customer who pays at minute 29. The scheduled message still arrives, so the consumer has to open the order and check before it sends a reminder. That is why, for this particular job, a task that scans the orders table every minute for orders unpaid after 30 minutes is often simpler than either broker.

## Use a PostgreSQL table with SKIP LOCKED for small loads

In a smaller system, with around 2,000 background jobs a day and PostgreSQL already there, I would keep them all in one table and let workers pick jobs with [`FOR UPDATE SKIP LOCKED`](https://steelreed.com/en/interview/transactions/select-for-update-skip-locked/). The job is written in the same transaction as the order, so you never have an order saved and its message missing.

Back to the team from the beginning: Kafka for `OrderPaid`, RabbitMQ for email, and a table scan for the reminders. Running both brokers is normal if someone can operate them. If nobody can, keep one and accept building what it lacks, or pay for a managed version.

```mermaid
flowchart TD
  A{"Need to re-read old events, or many independent readers?"} -->|"yes"| K["Kafka"]
  A -->|"no"| B{"Need routing, delays, priorities, do-once jobs?"}
  B -->|"yes"| R["RabbitMQ"]
  B -->|"no, a few thousand jobs/day"| D["DB table + SKIP LOCKED"]
```

When an interviewer asks "why not the other one", you can walk through this diagram and leave messages per second for the end.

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
