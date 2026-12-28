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

A record that always fails is called a poison pill, and retrying it forever blocks its whole partition. Give temporary errors a limited number of retries. Send permanent ones to a dead letter topic (DLT) and read on.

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

## 1. A poison pill blocks the records behind it

The log repeats the same JSON parse error at offset 41. The consumer reads in order, so until it gets past 41 it never reaches 42, and every order behind it waits.

Broken JSON is still broken on the hundredth try. A DB that is restarting is different: try again a few seconds later and it works. So the first job in the code is to separate these two kinds of error.

## 2. Configuring retries and a DLT in Spring Kafka

```java
var recoverer = new DeadLetterPublishingRecoverer(template);   // publish to <topic>-dlt
var handler = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3));
handler.addNotRetryableExceptions(ValidationException.class);  // permanent: straight to DLT
```

A temporary error is retried 3 times, 1 second apart, before it goes to the DLT. The partition waits during that time. If you can't afford the wait, move the record to a retry topic as in the diagram.

Broken JSON fails before your listener is called. Wrap the deserializer in `ErrorHandlingDeserializer` so the handler above can catch it.

## 3. Keeping per-key order with a DLT

Say the `Paid` event of order 7 is in the DLT. If that order needs its events in sequence, `Shipped` can't go ahead yet. Put `order-7` in a table of paused keys, and hold back any later record whose key is in it. Once `Paid` is fixed, replay order 7's events in their original order and remove the key. Other orders keep running as usual.

## Follow-up questions

- **What keeps a DLT from being forgotten?** An owner, alerts, a replay tool, and headers with the error, original offset and attempt count.
- **Retry in place or through a retry topic?** In place keeps order but blocks the partition; a retry topic doesn't block but reorders.
- **Trap:** Sending the record to the DLQ and calling it done. Skipping one event can corrupt every later event for that key, such as shipping an order whose payment was never recorded.
