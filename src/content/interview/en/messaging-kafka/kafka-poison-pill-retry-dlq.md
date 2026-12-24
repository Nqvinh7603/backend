---
title: "One record always makes the consumer throw: what happens, and how do you design retries and a DLQ that keep ordering?"
level: mid
access: pro
order: 530
subtopic: reliable-processing
tags: [kafka, retry, dlq, poison-pill]
posts: [kafka-so-partition-lag-va-tac-vu-dai, kafka-consumer-group-rebalance-va-liveness, rabbitmq-ack-prefetch-dlx-retry, spring-kafka-spring-amqp-thuc-chien]
related: [kafka-ordering-guarantees, idempotent-kafka-consumer, kafka-consumer-lag-scaling]
quiz:
  question: "A malformed JSON record always fails deserialization, and the handler retries it forever. What is the effect and the right fix?"
  options:
    - "The broker deletes the bad record from the partition after a few tries"
    - "Only that record is slow, later records keep running in parallel"
    - "The partition is stuck and lag grows; send permanent failures to a DLT and move on"
    - "Raise the retry count so the record eventually gets through"
  answer: 2
  why: "A consumer reads a partition in order, so one poison pill blocks every record behind it. A permanent error never passes no matter how many retries: send it to a dead letter topic with error headers, and use `ErrorHandlingDeserializer` for deserialization errors."
  wrong:
    - "The broker does not know about consumer errors and never deletes a record by read count. Records only go by retention."
    - "A consumer reads a partition in order. If the offset cannot pass the bad record, everything behind it waits too."
    - "Broken JSON fails no matter how many tries. Retries only help with temporary errors."
---

## Short answer

A **poison pill** is a record that always makes the consumer fail; retrying it forever **blocks the partition**. Classify errors: **transient** ones get bounded retries, **permanent** ones go to a **dead letter topic** (DLT) and processing moves on.

```mermaid
flowchart TB
  subgraph T["Topic orders"]
    P0["P0: 40, 41 bad, 42"]
  end
  P0 --> C["Group billing"]
  C -->|"transient: retry with backoff"| R["orders-retry"]
  R -->|"retries exhausted"| D
  C -->|"permanent error"| D["orders-dlt with error headers"]
  C -.->|"commit 42, move on"| P0
```

**3 points to say:**

1. A poison pill blocks the partition.
2. Permanent errors go to the DLT.
3. If order matters, same-key records wait.

## 1. Why does one record block a whole partition?

Like a baggage belt: one suitcase stuck at the gate and every bag behind it stops.

Consumers read a partition **sequentially**. A broken JSON record never passes however often it's retried, so lag keeps growing.

## 2. How do you configure Spring Kafka?

```java
var recoverer = new DeadLetterPublishingRecoverer(template);   // publish to <topic>-dlt
var handler = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3));
handler.addNotRetryableExceptions(ValidationException.class);  // permanent: straight to DLT
```

Deserialization errors happen before your code runs: use **`ErrorHandlingDeserializer`** so they become handleable errors.

## 3. What if you need per-key ordering?

Skipping one event can corrupt every later event for that key. Later records **with the same key** must wait (note the key in a "parked" table), then **replay in order** once fixed.

## Follow-up questions

- **What keeps a DLT from becoming a data graveyard?** An owner, alerts, a replay tool; headers with the error, original offset and attempt count.
- **Blocking or non-blocking retries?** Blocking keeps order but stalls; retry topics don't stall but reorder.
- **Trap:** "Just send it to the DLQ and you're done." When order matters, skipping one event can corrupt every later event for that key.
