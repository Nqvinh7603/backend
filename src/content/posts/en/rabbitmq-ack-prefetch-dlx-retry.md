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

Somebody sends an `OrderPaid` event with the currency code `VND2`. There is no such currency, so the listener throws. RabbitMQ sees that the work isn't done and delivers the message again, and the listener throws again. That happens four thousand times a second, with the CPU at 100% and 50,000 healthy messages waiting behind it.

The listener is right to throw. What the system lacks is configuration that says where a failed message should go.

## Ack, nack and requeue in RabbitMQ

RabbitMQ keeps a message until the consumer says it is done, which is called an ack. If the consumer dies before that, the message goes to another consumer with `redelivered=true`. That is how work doesn't get lost, and it is also how one job can run twice, so the step that takes money has to cope with [duplicates](https://steelreed.com/en/posts/idempotency-trong-he-thong-phan-tan/).

When a consumer can't process a message it rejects it, and there are two ways to do so. `requeue=true` puts it back on the queue, and it is redelivered almost instantly. `requeue=false` drops it, or passes it to a dead-letter exchange (DLX) if the queue has one.

Spring AMQP takes the first way by default whenever a listener throws. On a classic queue that loop has no end, and a message like this is called a poison message. Quorum queues have a limit: since RabbitMQ 4.0, a message returned more than 20 times is no longer delivered. If the queue has a DLX, the message moves there. If it doesn't, the message is deleted, and you lose the `VND2` order with no data left to investigate.

## Retry with backoff using a dead-letter exchange and TTL

Before retrying, tell two kinds of error apart. The currency code `VND2` stays wrong however many times you try. Permanent errors like this go straight to a separate queue, usually called a parking lot, with an alert so somebody opens it. A database timeout or a 503 from a partner may be gone in a few seconds, so it is worth another try, as long as there is a pause and a limit.

Don't pause with `Thread.sleep` in the listener, because a few failing messages are enough to stop the whole consumer. Move the message to another queue to wait.

```mermaid
flowchart LR
  Q["Queue orders"] --> C["Consumer"]
  C -->|"ack"| OK["Removed from queue"]
  C -->|"nack, requeue=false"| DLX{{"DLX"}}
  DLX --> W["Queue retry-10s (TTL)"]
  W -->|"TTL expires"| Q
  C -->|"after 3 attempts"| PL["Queue parking-lot"]
```

`retry-10s` is a queue with no consumers. A message sits there until its 10 seconds (the TTL) are up, and then that queue's own DLX returns it to `orders`.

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

The empty string is the default exchange, which delivers to the queue whose name equals the routing key. Many guides point the wait queue back at the main exchange. If you do that, every other service bound to that exchange receives the message again too, even though it handled the first one fine.

Set the TTL on the queue rather than on each message, because RabbitMQ only expires a message once it reaches the head. A 60-second message would block the 1-second one behind it.

What remains is a listener that picks the route. The number of waits so far is in the `x-death` header:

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

One kind of error never reaches that `try`: broken JSON fails while Spring is turning the message into an `OrderPaid`. Spring treats it as permanent and sends it to the DLX. In this setup it comes back 10 seconds later, fails again, and this time Spring discards it and leaves only a log line. If you need to keep such messages, accept the raw `Message` and convert it inside the `try`.

Since RabbitMQ 4.3, quorum queues can do the waiting themselves. With `x-delayed-retry-type=failed` and `x-delayed-retry-min=10000`, a returned message rests for 10 seconds, then 20 the next time, and so on. Let temporary errors requeue as usual, set `x-delivery-limit` to 3, point the DLX at the parking lot, and the wait queues can go. For something new, this is what I would pick, with Spring AMQP 4.0.6, 4.1.2 or 4.2 and later. Older versions return messages with `nack`, which a 4.3 broker no longer counts towards the limit.

## Choose prefetch by message processing time

The broker doesn't wait for one ack before it delivers the next message. It hands out many messages in advance, up to the prefetch, which is 250 by default in Spring AMQP. If each job takes a few milliseconds, that is a good number. If a job renders an invoice in 5 seconds, worker A is holding more than 20 minutes of work while worker B, just restarted, has nothing to do.

For slow or uneven jobs use 1 to 10. For fast, even ones, 100 to 300. Keep the ack deadline in mind as well: a quorum queue waits 30 minutes by default, then takes the message back and gives it to someone else. A job that runs for hours should be written to a table and acked right away, with its progress tracked there.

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
