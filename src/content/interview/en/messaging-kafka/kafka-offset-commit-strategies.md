---
title: "How do you commit Kafka offsets correctly: is auto-commit safe, and when does auto.offset.reset apply?"
level: mid
access: pro
order: 120
tags: [kafka, consumer, offset-commit]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-consumer-group-rebalance-va-liveness]
related: [messaging-delivery-semantics, idempotent-kafka-consumer, kafka-consumer-liveness-max-poll]
---

## Short answer

`enable.auto.commit=true` periodically (every 5 seconds by default) commits the offsets of whatever `poll()` returned, regardless of whether you finished processing. If you process asynchronously or on another thread, a crash can lose messages; if you crash before the next commit, messages are reprocessed. For important data, disable auto-commit and commit manually after processing. `auto.offset.reset` only applies when the group has no offset yet or its offset has aged out: `earliest` reads from the beginning, `latest` reads only new messages.

## Deep dive

```java
props.put("enable.auto.commit", "false");
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    for (var r : records) handle(r);          // idempotent
    if (!records.isEmpty()) consumer.commitAsync();
}
// on shutdown: consumer.commitSync() in finally
```

- `commitAsync` is fast but does not retry (so an old offset never overwrites a newer one); use `commitSync` on close or on rebalance to be sure.
- The committed offset is "the next offset to read", i.e. `lastProcessed + 1`. Spring Kafka handles this with `AckMode.BATCH` or `MANUAL`.
- Auto-commit is actually at-least-once safe if you process synchronously inside the poll loop, because the commit happens on the next `poll()`. The data-loss risk appears when you hand records to a thread pool and keep polling.

### Committing on rebalance

In `onPartitionsRevoked` (partitions taken back in an orderly way) commit what you have processed. In `onPartitionsLost` (the consumer was deemed dead and the partitions may already belong to someone else) do not commit: it will fail or overwrite the new owner's progress. Just clean up.

### `auto.offset.reset`

A new service that must process history uses `earliest`; a consumer that only cares about the present (realtime notifications) uses `latest`. `none` throws, useful when a human should decide. Note: a new group with `latest` skips every message sent before it first joined.

## Tips & follow-ups

- Senior point: store offsets in the same DB transaction as the processing result (`seek()` on startup) to get exactly-once with the DB.
- Follow-up: should you commit per record? It costs a request each; commit per batch or on a timer.
- **Common misconception:** `auto.offset.reset=earliest` makes the consumer re-read from the start on every restart. It only applies when there is no committed offset.
