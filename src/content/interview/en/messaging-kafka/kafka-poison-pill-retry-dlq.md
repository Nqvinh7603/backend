---
title: "One record always makes the consumer throw: what happens, and how do you design retries and a DLQ that keep ordering?"
level: mid
access: pro
order: 530
subtopic: reliable-processing
tags: [kafka, retry, dlq, poison-pill]
posts: [kafka-so-partition-lag-va-tac-vu-dai, kafka-consumer-group-rebalance-va-liveness]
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
---

## Short answer

If a record always fails and the consumer keeps retrying it or never commits past it, **the partition is stuck forever** (a **poison pill**). **Classify the error**: transient → **retry with backoff and a limit**; permanent → send it to a **dead letter topic** and move on.

```mermaid
flowchart TD
  R["Record throws exception"] --> E{"Transient error?"}
  E -->|"Yes"| B["Retry with backoff, limit"]
  B -->|"attempts used up"| D["Dead letter topic + error headers"]
  E -->|"No"| D
  D --> N["Commit, next record"]
```

**3 points to say:**

1. A poison pill **blocks the partition**: lag grows and later records never get processed.
2. Transient: **bounded retry with backoff**; permanent: **DLT with error headers**; for deserialization errors use **`ErrorHandlingDeserializer`**.
3. If per-key order matters, later records **with the same key must wait too** (a **parking set per key**), then **replay in order**.

## 1. How do you configure it in Spring Kafka?

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> t) {
    var recoverer = new DeadLetterPublishingRecoverer(t);          // -> orders.DLT
    var h = new DefaultErrorHandler(recoverer, new ExponentialBackOff(500, 2));
    h.addNotRetryableExceptions(ValidationException.class);       // permanent: no retry
    return h;
}
```

**Deserialization errors** happen before the listener: wrap with `ErrorHandlingDeserializer` so they also reach the DLT instead of crashing the consumer repeatedly.

## 2. Blocking or non-blocking retries?

| Aspect | In-place retry (blocking) | Retry topic (non-blocking) |
|---|---|---|
| Ordering | Kept | Broken: later records go first |
| When downstream is down | The partition stalls | The main partition keeps flowing |
| Suits | Order-sensitive events (order status) | Independent events (sending email) |

`@RetryableTopic` creates a chain `orders-retry-0`, `orders-retry-1`, `orders-dlt` with increasing delays.

## 3. How do you keep per-key order with a poison pill?

1. A record for key K goes to the DLQ: record K in a **"parking set"** (a DB table or state store).
2. Later records of K **go straight to that waiting area** without processing, so new events aren't applied to incomplete state.
3. After the fix: **replay in order**, then remove K from the parking set.

Other keys are unaffected.

## Follow-up questions

- **What keeps a DLQ from becoming a data graveyard?** An owner, alerts, a dashboard, a replay tool; store error headers (exception, original offset, attempt count).
- **The most common consumer design bug?** Infinite retries on permanent errors.
- **Trap:** "Just send it to the DLQ." If ordering matters, skipping one event can corrupt every later event for that key.
