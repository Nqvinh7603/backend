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

At 3 a.m. the database doesn't answer for 2 seconds. The Kafka listener that charges orders throws, Spring makes all 10 attempts within 50 ms, writes one `ERROR` line and moves on. 1,200 orders are skipped with no alert. The service next door uses RabbitMQ and has the opposite problem: one message with bad data is redelivered 4,000 times a second, the CPU is full and every other message waits.

## Default error handling in Spring Kafka and Spring AMQP

**By default Spring Kafka tries 10 times without a pause and drops the message, while Spring AMQP redelivers forever. You have to configure error handling yourself.**

| | Spring Kafka | Spring AMQP |
| --- | --- | --- |
| When the listener throws | `DefaultErrorHandler` makes 10 attempts without a pause | Back to the queue, and RabbitMQ delivers it again at once |
| After that | Logs and moves on, because stopping at one record stops the whole partition | Classic queues loop forever. Quorum queues stop after 20 times since RabbitMQ 4.0, and without a dead letter exchange (DLX) the message is deleted |

```mermaid
flowchart LR
  M["Message"] --> L["@KafkaListener / @RabbitListener"]
  L -->|"success"| C["Commit offset / ack"]
  L -->|"transient error"| B["Retry with backoff"]
  B -->|"out of attempts"| D["DLT / DLX"]
  L -->|"permanent error"| D
```

A temporary error, such as a dead database or a timeout, should wait and try again. A permanent one, such as bad data, should go straight to where a person looks at it.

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

- Spring Boot attaches this bean to your listeners. Create `orders-dlt` with at least as many partitions as the original topic. Before Spring Kafka 3.3 the suffix was `.DLT`.
- The partition stands still during the wait, so don't stretch it to minutes. For long waits use `@RetryableTopic`; in exchange, events with the same key lose their order.
- For Rabbit, `default-requeue-rejected=false` sends failed messages to the DLX. Spacing out attempts is covered in [the post on acks and DLX](https://steelreed.com/en/posts/rabbitmq-ack-prefetch-dlx-retry/).
- Spring Boot 4.2 needs `spring-boot-starter-rabbitmq` for `RabbitTemplate`; `spring-boot-starter-amqp` no longer brings it.

## Match listener concurrency to the partition count

**With Kafka, any consumers beyond the number of partitions sit idle.**

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Adding consumers | At most one per partition, counting all pods: 3 pods with a concurrency of 6 make 18 consumers | Really adds capacity |
| Order | Kept within each partition | Lost; use `x-single-active-consumer` if you need it |

To make Kafka faster still, add partitions or make each message cheaper to process.

## @Transactional on a listener doesn't give exactly-once

**`@Transactional` only covers the database. If the pod dies before committing the offset, the message is delivered and processed again.**

| Transaction | Ties together | Leaves out |
| --- | --- | --- |
| `@Transactional` | Database writes | The offset commit |
| Kafka, turned on with `transaction-id-prefix` | Reading, writing to another topic, committing the offset | The database |

So `chargeOnce` has to notice by itself that an order was already charged, using [a table of processed ids](https://steelreed.com/en/posts/idempotency-kafka-va-ipn-thanh-toan/) in the same transaction. To send an event onward, write it to an outbox.

## Test Kafka and RabbitMQ listeners with Testcontainers

**With a mocked `KafkaTemplate` tests stay green while the error configuration is wrong, because error handling happens in the listener container and the broker.**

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

`@ServiceConnection` puts the container's address into Spring's configuration for you. Keep containers `static` so tests share them, since a restart costs 5 to 10 seconds. Match the image tags to production.

Cases worth testing:

1. A normal message is processed exactly once.
2. The same message sent twice writes only one row.
3. A broken message ends up in the DLT.
4. A temporary error is retried and then succeeds.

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
