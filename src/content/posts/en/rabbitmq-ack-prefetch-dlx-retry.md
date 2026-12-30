---
title: "RabbitMQ: acks, prefetch, dead-letter exchanges and retry with backoff"
description: "One order with a bad currency code pins a consumer at 100% CPU while 50,000 other messages wait. Start from that incident to understand ack, nack and dead-letter exchanges, how to wait before retrying, and how much prefetch to allow."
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
A failed message put straight back on the queue returns at once and eats the CPU. If the data is wrong, move it to a separate queue for a person to look at; if the network or a partner failed, wait a few seconds and try again, always with a limit. Prefetch decides how much unfinished work each worker may hold, so keep it low for slow jobs.
:::

::::sheet
### Remember
- A consumer acks after processing, not on receipt.
- Retry transient failures with backoff, and send permanent failures straight to the DLQ.
- A low prefetch shares work more evenly; a high one is faster but can pile work up.
- Quorum queues have `x-delivery-limit`, 20 by default since RabbitMQ 4.0. Past it, a message with no DLX is deleted.
### Interview points
- What if a consumer dies mid-processing? → Its unacked messages go to another consumer with `redelivered=true`.
- How do you retry with backoff? → Use a wait queue with a TTL and a DLX that leads back to the same queue. Since 4.3, quorum queues have delayed retry built in.
- What is a poison message? → One that fails every time. Requeueing it burns CPU and blocks the queue.
### Common mistakes
- Leaving Spring AMQP to requeue by default when the listener throws, so a permanent error loops.
- Pointing the wait queue's DLX at the main exchange, so other services get the message again.
- Setting TTLs per message, so a 60 s message at the head of the wait queue blocks a 1 s one.
- Retrying with `Thread.sleep` in the listener, which stalls the consumer and slows the queue.
::::

Somebody sends an `OrderPaid` event with the currency code `VND2`, which doesn't exist, so the listener throws. RabbitMQ sees that the work isn't done and delivers it again, and the listener throws again. That happens four thousand times a second, with the CPU at 100% and 50,000 healthy messages waiting behind it.

## Ack, nack and requeue in RabbitMQ

**By default Spring AMQP puts a failed message back on the queue, so on a classic queue a permanent error loops forever.**

| What the consumer does | Where the message goes |
| --- | --- |
| Ack | Done, removed from the queue |
| Dies before the ack | To another consumer, with `redelivered=true` |
| Rejects, `requeue=true` | Back on the queue, redelivered almost instantly |
| Rejects, `requeue=false` | To the dead-letter exchange (DLX) if there is one, otherwise dropped |

One job can run twice, so the step that takes money has to cope with [duplicates](https://steelreed.com/en/posts/idempotency-trong-he-thong-phan-tan/).

A message that fails every time is called a poison message. Since RabbitMQ 4.0, a quorum queue stops delivering after 20 returns. Without a DLX the message is deleted, leaving no data to investigate.

## Retry with backoff using a dead-letter exchange and TTL

**Send temporary errors to a wait queue and retry with a limit. Put permanent errors aside at once for a person to look at.**

| Kind of error | Example | What to do |
| --- | --- | --- |
| Permanent | Currency code `VND2` | To a parking lot queue, with an alert |
| Temporary | Database timeout, a 503 from a partner | Wait and retry, with a limit |

```mermaid
flowchart LR
  Q["Queue orders"] --> C["Consumer"]
  C -->|"ack"| OK["Removed from queue"]
  C -->|"nack, requeue=false"| DLX{{"DLX"}}
  DLX --> W["Queue retry-10s (TTL)"]
  W -->|"TTL expires"| Q
  C -->|"after 3 attempts"| PL["Queue parking-lot"]
```

`retry-10s` has no consumers. After 10 seconds (the TTL) a message expires, and this queue's DLX returns it to `orders`. Don't use `Thread.sleep` in the listener, because a few failing messages stop the whole consumer.

```java
@Bean Queue orders() {
    return QueueBuilder.durable("orders").quorum()
        .deadLetterExchange("").deadLetterRoutingKey("retry-10s").build();
}
@Bean Queue retry10s() {
    return QueueBuilder.durable("retry-10s").quorum().ttl(10_000)
        .deadLetterExchange("").deadLetterRoutingKey("orders").build();
}
```

- The empty string is the default exchange, which delivers to the queue named like the routing key. Point at the main exchange instead and every other service bound to it receives the message again.
- Set the TTL on the queue. RabbitMQ only expires messages at the head, so with a TTL per message a 60-second one blocks the 1-second one behind it.

The listener picks the route from the number of waits so far, in the `x-death` header:

```java
@RabbitListener(queues = "orders", concurrency = "4")
void onOrder(OrderPaid event, @Header(name = "x-death", required = false)
             List<Map<String, ?>> death) {
    long waited = death == null ? 0 : (Long) death.get(0).get("count");
    try {
        billing.charge(event);                       // a normal return is an ack
    } catch (InvalidOrderException e) {
        parkingLot.send(event);                      // bad data: put it aside, no retry
    } catch (Exception e) {
        if (waited >= 3) { parkingLot.send(event); return; }     // enough, wait for a person
        throw new AmqpRejectAndDontRequeueException(e);          // on to retry-10s
    }
}
// application.yml
// spring.rabbitmq.listener.simple.prefetch: 20
// spring.rabbitmq.listener.simple.default-requeue-rejected: false   // the default is true
```

Broken JSON fails before it reaches the `try`. Spring sends it to the DLX, it returns 10 seconds later, fails again and is discarded, leaving one log line. To keep such messages, accept the raw `Message` and convert it inside the `try`.

For something new on RabbitMQ 4.3, I let the quorum queue do the waiting and drop the wait queues:

- `x-delayed-retry-type=failed`, `x-delayed-retry-min=10000`: rest 10 seconds, then 20, and so on.
- Requeue temporary errors as usual, set `x-delivery-limit` to 3, point the DLX at the parking lot.
- This needs Spring AMQP 4.0.6, 4.1.2 or 4.2 and later. Older versions use `nack`, which a 4.3 broker doesn't count towards the limit.

## Choose prefetch by message processing time

**Prefetch is how many messages a consumer is handed in advance. The slower the job, the lower it should be.**

| Job | Prefetch |
| --- | --- |
| Fast and even, a few milliseconds | 100 to 300 (Spring AMQP's default is 250) |
| Slow or uneven | 1 to 10 |

With 250 and a 5-second invoice job, worker A holds more than 20 minutes of work while worker B, just restarted, gets nothing.

A quorum queue waits 30 minutes for an ack by default, then gives the message to someone else. Write a job that runs for hours to a table, ack right away, and track its progress there.

## Exercises

### Exercise 1: Find why a RabbitMQ consumer runs at 100% CPU

The dashboard shows a classic queue `orders` with 50,000 messages, a `redeliver rate` of 4,000/s, an `ack rate` of 0 and consumer CPU at 100%. The log repeats `IllegalStateException: unknown currency VND2`. Spring AMQP is on its default settings. What is happening, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 1]
There is a poison message. The listener throws an ordinary exception, Spring AMQP returns it to the queue, and the broker delivers it again at once. An ack rate of zero next to a very high redeliver rate is the easiest sign to recognise.

In the first 15 minutes, add a DLX to the queue with a policy so you don't have to redeclare it, set `default-requeue-rejected: false`, then restart the consumer. Keep that order: if you change the setting while there is no DLX, the bad message is simply deleted. The other 50,000 messages will then flow by themselves.

The real fix is to separate the two kinds of error as above, alert when the parking lot has messages, and move to a quorum queue so redeliveries have a limit.
::::

For the container and publisher settings in Spring, see [Spring Kafka and Spring AMQP in practice](https://steelreed.com/en/posts/spring-kafka-spring-amqp-thuc-chien/).

## Useful phrases for interviews

- "We ack only after the database commit, so a crash means redelivery, not loss."
- "Requeueing a permanent failure creates a hot loop; it has to be dead-lettered instead."
- "A prefetch of 20 kept slow jobs from piling up on a single worker."
- "Retry with backoff in RabbitMQ is a wait queue with a TTL whose dead-letter exchange routes back to the original queue."
- "We count retries from the x-death header and park the message after three."
- "Quorum queues give us a delivery limit as a safety net against poison messages."
