---
title: "One record always makes the consumer throw: what happens, and how do you design retries and a DLQ that keep ordering?"
level: mid
access: pro
order: 530
subtopic: reliable-processing
tags: [kafka, retry, dlq, poison-pill]
posts: [kafka-so-partition-lag-va-tac-vu-dai, kafka-consumer-group-rebalance-va-liveness]
related: [kafka-ordering-guarantees, idempotent-kafka-consumer, kafka-consumer-lag-scaling]
---

## Short answer

If a consumer keeps retrying, or never commits past a bad record, **the partition is stuck forever** (a **poison pill**): lag grows and later records are never processed. **Classify errors**: **transient** ones (timeouts, a busy DB) get bounded retries with backoff; **permanent** ones (broken deserialization, bad data) go to a **dead letter topic** with error details, and processing moves on. If you need **per-key ordering**, later records of the same key must wait too.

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

## Summary

- A poison pill stalls the partition.
- Transient errors: bounded retries with backoff.
- Permanent errors: DLT with error headers.
- `ErrorHandlingDeserializer` for deserialization failures.
- Ordering needed: a per-key parking set, replayed in order.

## Follow-up questions

- **What keeps a DLQ from becoming a data graveyard?** An owner, alerts, a dashboard, a replay tool; store error headers (exception, original offset, attempt count).
- **The most common consumer design bug?** Infinite retries on permanent errors.
- **Trap:** "Just send it to the DLQ." If ordering matters, skipping one event can corrupt every later event for that key.
