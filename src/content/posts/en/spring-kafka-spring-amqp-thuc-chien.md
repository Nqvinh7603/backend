---
title: "Spring Kafka and Spring AMQP in practice: listeners, error handling, transactions, concurrency and tests"
description: "The database fails for two seconds at 3 a.m., 1,200 orders are never charged, and all that is left is a log line. What @KafkaListener and @RabbitListener do by default when something fails, how to configure them so messages don't vanish, and four tests to have before production."
date: 2026-12-05
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [spring-kafka, spring-amqp, kafka-listener, rabbit-listener, error-handling, testcontainers]
---

:::summary
When a listener throws, Spring Kafka retries 10 times in a row and then skips the message, while Spring AMQP puts it back on the queue and receives it again immediately. Neither default is good enough for orders. Spell it out: how long to wait between attempts, which errors not to retry, and where broken messages go. A listener that writes to a database still has to handle duplicates itself; `@Transactional` doesn't cover that.
:::

::::sheet
### Remember
- Kafka needs a `DefaultErrorHandler` with a `DeadLetterPublishingRecoverer` and growing backoff.
- RabbitMQ needs `default-requeue-rejected: false` and a DLX.
- A DLT needs at least as many partitions as the source topic.
- Test async code with Awaitility, not `Thread.sleep`.
### Interview points
- What happens when a listener throws? → Kafka makes 10 attempts, then skips. RabbitMQ redelivers forever, but quorum queues stop after 20.
- Does `@Transactional` on a listener give exactly-once? → No, it only covers the database, so the listener must still handle duplicates.
- What does `concurrency=12` do with 6 partitions? → Six threads have no work. Add partitions to go faster.
### Common mistakes
- Waiting minutes between retries in a Kafka listener, which stalls the partition and can cause rebalances.
- Using `@RetryableTopic` where per-key order matters.
- Testing only with H2 and `@EmbeddedKafka`, then trusting it to work on real Kafka.
::::

At 3 a.m. the database doesn't answer for 2 seconds. The Kafka listener that charges orders throws, Spring makes all 10 attempts within 50 ms, writes one `ERROR` line and moves on to the next message. By the time the database is back, 1,200 orders have been skipped. The offset has moved past them, so nothing comes back by itself, and no alert has fired.

The service next door uses RabbitMQ and has the opposite problem. One message with invalid business data is delivered again and again, 4,000 times a second. The CPU is full and every other message waits.

The two annotations, `@KafkaListener` and `@RabbitListener`, look the same. When something fails they do opposite things.

## Default error handling in Spring Kafka and Spring AMQP

Spring Kafka uses `DefaultErrorHandler`, which by default makes 10 attempts without a pause, then logs the error and moves on. It has to move on, because Kafka is read in order and stopping at one record stops the whole partition.

Spring AMQP returns the message to the queue whenever the listener throws, and RabbitMQ delivers it again right away. On a classic queue this never ends. Quorum queues stop after 20 times since RabbitMQ 4.0, but if the queue has no dead letter exchange (DLX), the message is then deleted.

```mermaid
flowchart LR
  M["Message"] --> L["@KafkaListener / @RabbitListener"]
  L -->|"success"| C["Commit offset / ack"]
  L -->|"transient error"| B["Retry with backoff"]
  B -->|"out of attempts"| D["DLT / DLX"]
  L -->|"permanent error"| D
```

The picture shows what you want on both sides. A temporary error, such as a database that is down or a timeout, should wait and try again. A permanent one, such as bad data, should skip the retries and go straight to a place where a person looks at it.

```java
@Bean DefaultErrorHandler kafkaErrors(KafkaTemplate<Object, Object> template) {
    var dlt = new DeadLetterPublishingRecoverer(template);     // → orders-dlt, same partition
    var backOff = new ExponentialBackOffWithMaxRetries(3);     // 1 s, 2 s, 4 s
    backOff.setInitialInterval(1_000);
    backOff.setMultiplier(2.0);
    var handler = new DefaultErrorHandler(dlt, backOff);
    handler.addNotRetryableExceptions(ValidationException.class);   // straight to the DLT
    return handler;
}

@KafkaListener(topics = "orders", groupId = "billing", concurrency = "6")   // = 6 partitions
void onOrder(OrderPaid e) { billing.chargeOnce(e); }          // idempotent by e.id()

// Rabbit: spring.rabbitmq.listener.simple.default-requeue-rejected=false
//         + an x-dead-letter-exchange on the orders queue
```

Spring Boot attaches this `DefaultErrorHandler` bean to your listeners. Broken messages go to the topic `orders-dlt`, to the same partition number as the original, so create that topic with at least as many partitions. Older articles often call it `orders.DLT`; the suffix changed in Spring Kafka 3.3.

On the RabbitMQ side, a Spring Boot 4.2 project declares `spring-boot-starter-rabbitmq` to get `RabbitTemplate`. Older guides name `spring-boot-starter-amqp`, which no longer brings `RabbitTemplate` in this version.

Waiting 1, 2 and then 4 seconds is reasonable. The partition stands still during the wait, so don't stretch it to minutes. If you need a long wait, `@RetryableTopic` moves the message to a separate topic to try later, and in exchange events with the same key are no longer in order.

On the Rabbit side, `default-requeue-rejected=false` sends failed messages to the DLX and keeps them out of the queue. How to space out the attempts is covered in [the post on acks and DLX](https://steelreed.com/en/posts/rabbitmq-ack-prefetch-dlx-retry/).

## Match listener concurrency to the partition count

`concurrency = "6"` in the code above matches 6 partitions. Each partition goes to only one consumer in the group, so with 12, six threads have no work. Count the pods as well: 3 pods with a concurrency of 6 make 18 consumers for 6 partitions. To go faster, add partitions or make each message cheaper to process.

RabbitMQ has no partitions, so adding consumers to a queue really does add capacity. What you lose is order, because two consumers hold two neighbouring messages and the later one may finish first. If a flow needs order, declare its queue with `x-single-active-consumer`.

## @Transactional on a listener doesn't give exactly-once

AI-written code often puts `@Transactional` on a listener and calls it exactly-once. That transaction belongs to the database. If the commit succeeds and the pod dies before committing the offset, the message is delivered again and processed once more.

Kafka has its own transactions, turned on with `transaction-id-prefix`. They tie together reading, writing to another topic and committing the offset, and the database is still outside. So `chargeOnce` above has to notice by itself that an order has already been charged, using [a table of processed ids](https://steelreed.com/en/posts/idempotency-kafka-va-ipn-thanh-toan/) in the same transaction. If the listener needs to send an event onward, write it to an outbox.

## Test Kafka and RabbitMQ listeners with Testcontainers

If you mock `KafkaTemplate`, the tests are green while the error configuration is still wrong, because everything above happens in the listener container and in the broker.

```java
@SpringBootTest @Testcontainers
class OrderListenerIT {
  @Container @ServiceConnection static KafkaContainer kafka = new KafkaContainer("apache/kafka:4.1.0");
  @Container @ServiceConnection static RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:4-management");
  @Autowired KafkaTemplate<String, String> template;

  @Test void poisonGoesToDlt() {
    template.send("orders", "o-1", "{\"currency\":\"VND2\"}");
    await().atMost(Duration.ofSeconds(10)).until(() -> dltRecords("orders-dlt").size() == 1);
  }
}
```

`@ServiceConnection` puts the container's address into Spring's configuration for you. Keep the containers `static` so tests share them, since starting them again for each class costs 5 to 10 seconds every time. Change the image tags to match what you run in production.

Four cases are worth having: a normal message is processed exactly once, the same message sent twice writes only one row, a broken message ends up in the DLT, and a temporary error is retried and then succeeds.

## Exercises

### Exercise 1: Fix a Kafka listener with @Transactional, concurrency 12

An AI introduces its listener as "exactly-once, scales well". The code has `@Transactional` and `@KafkaListener(topics = "payments", concurrency = "12")` on a topic with 6 partitions. Inside, it calls `repo.save(payment)` and then `kafkaTemplate.send("ledger", ...)`. No error handler is declared. Find the bugs, think of a test for each one, then fix them.

::::deep[Solution to Exercise 1]
"Scales well" is wrong because of the 12. The topic has 6 partitions, so six threads are given nothing. Print the partitions assigned to each consumer and you will see it.

"Exactly-once" is wrong too. If the database commits and the pod dies before the offset is committed, the payment is written twice. The test: send the same message twice and count the rows. And since `send` isn't part of the database transaction, the `ledger` event may already be gone after a rollback.

The third bug isn't in the introduction: with the default error handler, a database that is down for 2 seconds means the message is skipped. The test: make the repository throw for a few seconds and check that the message is still processed, or sits in `payments-dlt`.

The fix: `concurrency = "6"`, store `payment.id` in a `processed_message` table in the same transaction, send the `ledger` event through an outbox, and declare a `DefaultErrorHandler` as in this post.
::::

## Useful phrases for interviews

- "Out of the box, Spring Kafka's error handler retries ten times without backoff and then skips the record."
- "Spring AMQP requeues on any ordinary exception, so a permanent failure becomes a hot loop unless you dead-letter it."
- "I add a dead-letter publishing recoverer with exponential backoff and mark validation errors as non-retryable."
- "Kafka transactions give exactly-once inside Kafka, but the database write still needs an idempotent consumer."
- "Listener concurrency above the partition count just leaves threads idle."
- "I test listeners against real brokers with Testcontainers and wait with Awaitility, never Thread.sleep."
