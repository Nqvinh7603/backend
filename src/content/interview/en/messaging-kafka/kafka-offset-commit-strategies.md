---
title: "How do you commit Kafka offsets correctly: is auto-commit safe, and when does auto.offset.reset apply?"
level: mid
access: pro
order: 410
subtopic: consumer
tags: [kafka, consumer, offset-commit]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-consumer-group-rebalance-va-liveness]
related: [messaging-delivery-semantics, idempotent-kafka-consumer, kafka-consumer-liveness-max-poll]
---

## Short answer

`enable.auto.commit=true` **commits periodically** (every 5 seconds by default) the offsets of whatever `poll()` returned, **regardless of whether you've finished processing**. With async or off-thread processing a crash can **lose messages**; a crash before the commit means messages are **processed again**. For important data, **disable auto-commit and commit manually after processing**. `auto.offset.reset` **only applies when the group has no offset** (or it expired with retention).

## 1. How do you commit manually?

```java
props.put("enable.auto.commit", "false");
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    for (var r : records) handle(r);              // idempotent
    if (!records.isEmpty()) consumer.commitAsync();
}
// on shutdown: consumer.commitSync() in finally
```

- **`commitAsync`** is fast but doesn't retry (so an old offset can't overwrite a newer one); **`commitSync`** on close or rebalance.
- The committed offset is **"the next offset to read"**, i.e. `lastProcessed + 1`. Spring Kafka handles this with `AckMode.BATCH` or `MANUAL`.

## 2. Is auto-commit always dangerous?

**Not quite.** If you **process synchronously inside the poll loop**, auto-commit is still at-least-once, because the commit happens in the next `poll()`. The **data-loss** risk appears when you **hand records to a thread pool and keep polling**.

## 3. How do you commit during a rebalance?

| Callback | Situation | Action |
|---|---|---|
| `onPartitionsRevoked` | Partitions taken away in an orderly way | Commit processed offsets |
| `onPartitionsLost` | The consumer was deemed dead; partitions may already belong to someone else | **Don't commit**, just clean up |

## 4. Which `auto.offset.reset`?

| Value | Suits |
|---|---|
| `earliest` | A new service that must process history |
| `latest` | Only the present matters (realtime notifications); a new group skips everything sent before it first joins |
| `none` | Throws an error, letting a human decide |

## Summary

- Auto-commit doesn't know whether you've finished.
- Important data: commit manually after processing.
- `commitAsync` in the loop, `commitSync` on close/rebalance.
- Never commit in `onPartitionsLost`.
- `auto.offset.reset` only applies without an offset.

## Follow-up questions

- **Exactly-once with a DB?** Store the offset in the same DB transaction as the result, and `seek()` to it on startup.
- **Commit per record?** Too many requests; commit per batch or on a timer.
- **Trap:** "`earliest` makes consumers re-read from the start on every restart." It only matters when there's no committed offset.
