---
title: "One record always makes the consumer throw: what happens, and how do you design retries and a DLQ that keep ordering?"
level: mid
access: pro
order: 160
tags: [kafka, retry, dlq, poison-pill]
posts: [kafka-so-partition-lag-va-tac-vu-dai, kafka-consumer-group-rebalance-va-liveness]
related: [kafka-ordering-guarantees, idempotent-kafka-consumer, kafka-consumer-lag-scaling]
---

## Short answer

If the consumer keeps retrying or never commits past that record, the partition is stuck forever (a "poison pill"): lag grows and later records are never processed. Classify errors: transient ones (timeouts, busy DB) get bounded retries with backoff; permanent ones (broken deserialisation, invalid data) go to a dead letter topic with error details, and you move on. To keep per-key ordering, once a key's record goes to the DLQ, later records for that key must wait or follow it.

## Deep dive

### Spring Kafka

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> t) {
    var recoverer = new DeadLetterPublishingRecoverer(t);  // -> orders.DLT
    var h = new DefaultErrorHandler(recoverer, new ExponentialBackOff(500, 2));
    h.addNotRetryableExceptions(ValidationException.class);
    return h;
}
```

Deserialisation errors happen before the listener; wrap with `ErrorHandlingDeserializer` so they also reach the DLT instead of crashing the consumer in a loop.

### Blocking vs non-blocking retries

| | In-place (blocking) | Retry topics (non-blocking) |
|---|---|---|
| Ordering | Kept | Broken: later records go first |
| Lag when downstream is down | Partition stalls | Main partition keeps flowing |
| Fits | Order-sensitive events (order state) | Independent events (send email) |

`@RetryableTopic` creates a chain like `orders-retry-0`, `orders-retry-1`, `orders-dlt` with growing delays.

### Keeping per-key order with a poison pill

When key K's record goes to the DLQ, record K in a "parking set" (a DB table or state store). Later records for K are routed straight to that holding area instead of being processed, so you never apply new events on incomplete state. After fixing the cause, replay in order and remove K from the parking set. Other keys are unaffected.

## Tips & follow-ups

- A DLQ needs an owner: alerts, a dashboard, a replay tool; a DLQ nobody watches is where data goes to die.
- Store error headers (exception, original offset, attempt count) with the DLQ message.
- Senior point: infinite retries on permanent errors is the most common consumer design bug.
- **Common misconception:** sending it to the DLQ solves it. If ordering matters, skipping one event can corrupt every later event for that key.
