---
title: "Spring Kafka and Spring AMQP in practice: listeners, error handling, transactions, concurrency and tests"
description: "The dangerous defaults of @KafkaListener and @RabbitListener: DefaultErrorHandler skips a record after 10 attempts, Spring AMQP requeues forever, DLTs and DLXs, transactions that don't cover the database, concurrency vs partition count, and testing with Testcontainers."
date: 2026-12-05
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [spring-kafka, spring-amqp, kafka-listener, rabbit-listener, error-handling, testcontainers]
---

:::summary
```mermaid
flowchart LR
  M["Message"] --> L["@KafkaListener / @RabbitListener"]
  L -->|"success"| C["Commit offset / ack"]
  L -->|"transient error"| B["Retry with backoff"]
  B -->|"out of attempts"| D["DLT / DLX"]
  L -->|"permanent error"| D
```

- **Spring Kafka** by default tries 10 times with no wait, then **logs and skips** the record: silent loss.
- **Spring AMQP** by default **requeues forever** when the listener throws an ordinary exception: a poison message.
- Configure it explicitly: backoff, a list of non-retryable errors, a **DLT** (Kafka) or **DLX** (RabbitMQ).
- A Kafka transaction **doesn't cover** the database; the consumer still has to be idempotent.
- `concurrency` above the partition count leaves threads idle; several consumers on one Rabbit queue lose ordering.

**Read on if:** you're about to review an AI-written listener that claims "exactly-once", or you just saw messages vanish without a trace.
:::

::::sheet
### Remember
- Kafka: `DefaultErrorHandler` + `DeadLetterPublishingRecoverer` + `ExponentialBackOff`.
- Rabbit: `default-requeue-rejected: false` + a DLX.
- A DLT needs at least as many partitions as the source topic.
- Test async code with Awaitility, not `Thread.sleep`.
### Interview points
- What happens when a listener throws? → Kafka: 10 attempts then skip; Rabbit: requeue forever. Configure both.
- Does `@Transactional` on a listener give exactly-once? → Not for the DB; only consume-process-produce inside Kafka.
- `concurrency=12` with 6 partitions? → 6 idle threads; scale with partitions.
### Common mistakes
- Long blocking retries (minutes) in a Kafka listener: the partition stalls and rebalances follow.
- `@RetryableTopic` on a flow that needs ordering: retry topics break per-key order.
- Testing with H2 and `@EmbeddedKafka`, then trusting it to work on real Kafka.
::::

## 1. The problem

A Kafka listener hits a 2-second database blip at 3 a.m. Ten attempts finish in 50 ms, the record is skipped and the offset moves on: 1,200 orders never get charged, leaving one `ERROR` log line. On the RabbitMQ side, one bad message makes a consumer requeue 4,000 times a second.

## 2. Key idea

The annotations look alike, but their error defaults are opposite. Configure both.

| | Spring Kafka | Spring AMQP |
| --- | --- | --- |
| Default on error | `DefaultErrorHandler`: 10 attempts back to back, then log and **skip** | requeue **forever** (except message conversion errors) |
| Use instead | backoff + `DeadLetterPublishingRecoverer` → topic `orders.DLT` | `default-requeue-rejected: false` + DLX + a TTL wait queue |
| Non-blocking retry | `@RetryableTopic` (`-retry`, `-dlt` topics) | TTL + DLX |
| Default ack | commit offsets after each `poll` batch (`AckMode.BATCH`) | ack when the listener returns (`AUTO`) |
| `concurrency` | consumer threads; useful maximum = partition count | `"3-10"`: scales consumers on one queue up and down |
| Ordering | kept per partition, one thread per partition | lost with > 1 consumer; needs `x-single-active-consumer` |

### 2.1 What does a transaction cover?

`transaction-id-prefix` turns on **Kafka transactions**: read, process, write to another topic and commit the offset as one unit (**exactly-once inside Kafka**). The database sits outside: commit to the DB, crash before the offset commit, and the message is redelivered. The way to live with it: an **idempotent** consumer (a `processed_message` table), and outgoing events through an **outbox**. Rabbit: `channelTransacted` is several times slower; use **publisher confirms** instead.

The dedup details are in [Idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan).

## 3. In Java

Error handling for Spring Kafka; Spring Boot wires this bean into the container factory.

```java
@Bean DefaultErrorHandler kafkaErrors(KafkaTemplate<Object, Object> template) {
    var dlt = new DeadLetterPublishingRecoverer(template);     // → orders.DLT, same partition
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

Other languages: Go/Node.js have no listener container; write the retry loop and DLQ yourself, as above.

::::deep[Testing with Testcontainers]
Test against a real broker, not a mocked template. Four cases at minimum: exactly once, a duplicate delivery writes one row, a poison message lands in the DLT/DLX, a transient failure retries and then succeeds.

```java
@SpringBootTest @Testcontainers
class OrderListenerIT {
  @Container @ServiceConnection static KafkaContainer kafka = new KafkaContainer("apache/kafka:4.1.0");
  @Container @ServiceConnection static RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:4-management");
  @Autowired KafkaTemplate<String, String> template;

  @Test void poisonGoesToDlt() {
    template.send("orders", "o-1", "{\"currency\":\"VND2\"}");
    await().atMost(Duration.ofSeconds(10)).until(() -> dltRecords("orders.DLT").size() == 1);
  }
}
```

- `@ServiceConnection` (Spring Boot 3.1+) sets the bootstrap servers and Rabbit host for you; no `@DynamicPropertySource` needed.
- `@EmbeddedKafka` is fast but isn't the broker build you run in production; keep it for unit tests of configuration.
- Share containers across the suite (static), or each class pays 5–10 seconds of startup.
::::

## 4. Working with AI

**Hand to AI:** generating the error handler config, the DLT/DLX, and the four Testcontainers tests above.

**Check in AI-written code:**

- [ ] There's a `DefaultErrorHandler` with backoff and a recoverer; not the default.
- [ ] Rabbit has `default-requeue-rejected: false` and a DLX.
- [ ] Validation errors are on the non-retryable list.
- [ ] `concurrency` ≤ partition count; Rabbit flows that need ordering use a single active consumer.
- [ ] No "exactly-once" claim when the listener writes to a DB without dedup.

## 5. Exercises

### Exercise 1: Review an AI-written listener

The AI writes: "Exactly-once listener, scales well." Code: `@Transactional` + `@KafkaListener(topics = "payments", concurrency = "12")` on a 6-partition topic; the method does `repo.save(payment)` then `kafkaTemplate.send("ledger", ...)`; no error handler declared. Find the bugs, name a test that proves each, and fix them.

::::deep[Solution to Exercise 1]
- **12 threads, 6 partitions:** 6 threads get no partition. Scale by adding partitions, not threads.
- **Not exactly-once:** `@Transactional` is a DB transaction; the `send` isn't in it (or sits in a separate Kafka transaction). DB commits, crash before the offset commit → reprocessed, `payment` written twice. Test: kill the consumer after `save`, redeliver, count rows.
- **Default error handler:** a short DB blip → 10 attempts in a few ms, then skipped. Test: block the DB for 2 seconds and check the record lands in the DLT instead of vanishing.
- **Fix:** `concurrency=6`; a `processed_message` table keyed by `payment.id` in the same DB transaction; the `ledger` event goes through an outbox; a `DefaultErrorHandler` with backoff and a DLT.
::::

## Summary

- Spring Kafka skips a record after 10 attempts by default; Spring AMQP requeues forever.
- Always configure backoff, non-retryable errors, and a DLT or DLX.
- Kafka transactions don't cover the DB: idempotent consumers and an outbox.
- Scale Kafka with partitions; several Rabbit consumers lose ordering.
- Test with Testcontainers on a real broker, waiting with Awaitility.

Read more: [RabbitMQ: acks, prefetch, DLX and retry](/en/posts/rabbitmq-ack-prefetch-dlx-retry).

## Useful phrases for interviews

- "Out of the box, Spring Kafka's error handler retries ten times without backoff and then skips the record."
- "Spring AMQP requeues on any ordinary exception, so a permanent failure becomes a hot loop unless you dead-letter it."
- "I add a dead-letter publishing recoverer with exponential backoff and mark validation errors as non-retryable."
- "Kafka transactions give exactly-once inside Kafka, but the database write still needs an idempotent consumer."
- "Listener concurrency above the partition count just leaves threads idle."
- "I test listeners against real brokers with Testcontainers and wait with Awaitility, never Thread.sleep."
