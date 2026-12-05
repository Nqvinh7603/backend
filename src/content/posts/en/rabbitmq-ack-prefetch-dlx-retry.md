---
title: "RabbitMQ: acks, prefetch, dead-letter exchanges and retry with backoff"
description: "Processing RabbitMQ messages safely: ack, nack and requeue, how to choose prefetch (QoS), dead-letter exchanges, a retry-with-backoff pattern using TTL + DLX, and how to stop a poison message before it burns your CPU."
date: 2026-12-05
area: messaging
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [rabbitmq, ack, prefetch, dead-letter-exchange, retry, poison-message]
---

> **RabbitMQ** series: [1. Exchanges, bindings and routing keys](/en/posts/rabbitmq-exchange-queue-routing) · **2. Acks, prefetch, DLX and retry**

:::summary
```mermaid
flowchart LR
  Q["Queue orders"] --> C["Consumer"]
  C -->|"ack"| OK["Removed from queue"]
  C -->|"nack, requeue=false"| DLX{{"DLX"}}
  DLX --> W["Queue retry-10s (TTL)"]
  W -->|"TTL expires"| Q
  C -->|"after 3 attempts"| PL["Queue parking-lot"]
```

- The broker deletes a message only after the **ack**; if the consumer dies first, the message is redelivered.
- `nack` + **requeue=true** on a permanent failure is an endless loop: a **poison message**.
- **Prefetch** caps unacked messages per consumer; Spring AMQP defaults to 250.
- A **dead-letter exchange** (DLX) receives messages that were rejected, expired or overflowed.
- Retry with backoff: a wait queue with a TTL that expires back into the main queue; after N tries, a parking lot.

**Read on if:** one bad message pins a consumer at 100% CPU, or one worker hoards all the work while others sit idle.
:::

::::sheet
### Remember
- Ack after processing, not on receipt.
- Transient failure: retry with backoff. Permanent failure: straight to the DLQ.
- Low prefetch: fair, slower. High prefetch: fast, easy to pile up.
- Quorum queues have `x-delivery-limit` (20 by default in RabbitMQ 4.0).
### Interview points
- Consumer dies mid-processing? → Unacked messages go to another consumer with `redelivered=true`.
- Retry with backoff in RabbitMQ? → A TTL on a wait queue + a DLX pointing back to the main exchange.
- What's a poison message? → One that always fails; requeueing it burns CPU and blocks the queue.
### Common mistakes
- Spring AMQP requeues by default when the listener throws: a permanent error becomes a loop.
- One wait queue with per-message TTLs: a 60 s message at the head blocks a 1 s one behind it.
- Retrying with `Thread.sleep` in the listener: it holds prefetch slots and slows the whole queue.
::::

## 1. The problem

An `OrderPaid` event carries a currency code `VND2` that doesn't exist. The listener throws, and the broker redelivers it immediately, 4,000 times a second. CPU sits at 100% and 50,000 good messages wait behind it. Meanwhile worker A holds 250 unacked messages and worker B is idle.

## 2. Key idea

The broker keeps a message until the consumer **acks** it. The consumer has three choices:

| Command | Result | Use when |
| --- | --- | --- |
| `ack` | message deleted | processing is done |
| `nack`, requeue=true | back in the queue, redelivered at once | a very brief glitch (rarely right) |
| `nack`/`reject`, requeue=false | deleted, or sent to the **DLX** if the queue has one | permanent failure, or to retry later |

No ack and the channel closes (the consumer died): the message returns to the queue with `redelivered=true`. So processing must be **idempotent**.

**Prefetch** (`basic.qos`) is the maximum number of delivered but unacked messages. Low (1–10): work is shared fairly and slow jobs don't pile up on one worker. High (100–300): good throughput for fast, uniform jobs.

### 2.1 How do you retry with backoff?

Plain RabbitMQ queues have no built-in "redeliver in 10 seconds". The standard pattern:

1. The main queue `orders` has `x-dead-letter-exchange=retry`.
2. Transient failure: `reject` with requeue=false → the message goes to a wait queue `retry-10s` with `x-message-ttl=10000`.
3. The wait queue's DLX points back to the main exchange: when the TTL expires, the message returns to `orders`.
4. Read the `x-death` header (the attempt count): after 3, send it to a **parking lot** for a human.

Growing backoff uses several wait queues: `retry-1s`, `retry-10s`, `retry-60s`. Put the TTL **on the queue**, because a per-message TTL only expires when the message reaches the head.

Watch the simulation: [RabbitMQ: delayed retry and a dead-letter queue](/en/architecture/rabbitmq-dlx-retry/).

| Failure type | Example | Handling |
| --- | --- | --- |
| Transient | DB timeout, a 503 from a partner | retry with backoff, at most N times |
| Permanent | invalid data, a validation failure | straight to the DLQ, no retry |

## 3. In Java

Spring AMQP: turn off the default requeue and classify errors.

```java
@RabbitListener(queues = "orders", concurrency = "4")
void onOrder(OrderPaid event, @Header(name = "x-death", required = false)
             List<Map<String, ?>> death) {
    long attempts = death == null ? 0 : (Long) death.get(0).get("count");
    try {
        billing.charge(event);                       // acked automatically on normal return
    } catch (InvalidOrderException e) {
        parkingLot.send(event);                      // permanent failure: no retry
    } catch (TransientException e) {
        if (attempts >= 3) { parkingLot.send(event); return; }   // ack, wait for a human
        throw new AmqpRejectAndDontRequeueException(e);          // → DLX → retry-10s
    }
}
// application.yml
// spring.rabbitmq.listener.simple.prefetch: 20
// spring.rabbitmq.listener.simple.default-requeue-rejected: false   // default true: a loop
```

Other languages: Go/Node.js call `Nack(requeue=false)` and let the DLX do the rest; same pattern.

::::deep[Delivery limits, consumer timeouts and the delayed exchange]
- Quorum queues count redeliveries; past **`x-delivery-limit`** the message is dropped or dead-lettered. Since RabbitMQ 4.0 the default is 20: a safety net for poison messages, not a replacement for classifying errors.
- **Consumer timeout** (30 minutes by default): hold an unacked message too long and the broker closes the channel and redelivers. Jobs that run for hours should ack early and track state elsewhere.
- The **delayed message exchange** plugin gives per-message delays, but stores them on one node without replication: not for millions of messages or critical data.
- Message conversion errors (bad JSON, `MessageConversionException`) are already treated as fatal by Spring AMQP and not requeued; ordinary business exceptions are.
- `spring.rabbitmq.listener.simple.retry.enabled=true` retries **in memory**, blocking the thread and holding prefetch slots; only fit for retries of a few hundred ms.
::::

## 4. Working with AI

**Hand to AI:** declaring the main queue, wait queue, DLX and parking lot, plus a Testcontainers test that fails 4 times.

**Check in AI-written code:**

- [ ] `default-requeue-rejected: false`, or it throws `AmqpRejectAndDontRequeueException`.
- [ ] Permanent failures go straight to the DLQ, skipping retry.
- [ ] Retries are capped (reading `x-death` or `x-delivery-limit`).
- [ ] No `Thread.sleep` in the listener.
- [ ] Prefetch is explicit and fits the per-message processing time.

## 5. Exercises

### Exercise 1: Read a 100% CPU incident

Dashboard: queue `orders` holds 50,000 messages, `redeliver rate` 4,000/s, `ack rate` 0, consumer CPU at 100%. The log repeats `IllegalStateException: unknown currency VND2`. Default Spring AMQP config. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 1]
- **Diagnosis:** a poison message (bad currency code). The listener throws an ordinary exception, Spring AMQP requeues by default, and the broker redelivers at once. It occupies the head of the queue and the CPU; good messages aren't processed.
- **15 minutes:** set `default-requeue-rejected: false` and add a DLX to the queue (via a policy, no need to redeclare the queue), restart the consumer; the bad message moves to the DLQ.
- **Root fix:** classify errors (validation → DLQ at once; timeouts → retry with backoff), alert when the DLQ has messages, and use quorum queues so `x-delivery-limit` is a safety net.
::::

## Summary

- Ack after processing; if the consumer dies, the message is redelivered.
- Requeueing a permanent failure creates a poison message that burns CPU.
- Prefetch is the number of unacked messages per consumer: low is fair, high is fast.
- Retry with backoff = a wait queue with a TTL + a DLX back to the main queue, counted with `x-death`.
- Past the limit, park the message and alert.

Read more: [Spring Kafka and Spring AMQP in practice](/en/posts/spring-kafka-spring-amqp-thuc-chien).

## Useful phrases for interviews

- "We ack only after the database commit, so a crash means redelivery, not loss."
- "Requeueing a permanent failure creates a hot loop; it has to be dead-lettered instead."
- "A prefetch of 20 kept slow jobs from piling up on a single worker."
- "Retry with backoff in RabbitMQ is a wait queue with a TTL whose dead-letter exchange points back to the main exchange."
- "We count attempts from the x-death header and park the message after three."
- "Quorum queues give us a delivery limit as a safety net against poison messages."
