---
title: "How do you commit Kafka offsets correctly: is auto-commit safe, and when does auto.offset.reset apply?"
level: mid
access: pro
order: 410
subtopic: consumer
tags: [kafka, consumer, offset-commit]
posts: [cau-hinh-kafka-theo-muc-tieu, kafka-consumer-group-rebalance-va-liveness]
related: [messaging-delivery-semantics, idempotent-kafka-consumer, kafka-consumer-liveness-max-poll]
quiz:
  question: "A consumer has `enable.auto.commit=true`, calls `poll()` and hands records to a thread pool. The service crashes right after an auto-commit. What is the risk?"
  options:
    - "Records are reprocessed, since auto-commit only runs after processing"
    - "No risk, auto-commit waits for the thread pool before committing"
    - "The consumer rereads the topic from the start per `auto.offset.reset`"
    - "Records that were committed but not yet processed are lost"
  answer: 3
  why: "Auto-commit commits whatever `poll()` returned without knowing if it was processed, so records still in the thread pool are lost. `auto.offset.reset` only applies when the group has no offset."
---

## Short answer

`enable.auto.commit=true` **commits periodically** (every 5 seconds by default) whatever `poll()` returned, **without knowing whether processing finished**, so you can lose or repeat messages. For important data: **turn off auto-commit and commit manually after processing**.

```mermaid
flowchart TD
  P["poll gets a batch"] --> X["Finish each record"]
  X --> C["commitAsync in the loop"]
  C --> P
  X -->|"closing or revoked"| S["commitSync"]
  P -->|"group has no offset"| A["Use auto.offset.reset"]
```

**3 points to say:**

1. Auto-commit **doesn't know whether you finished**: processing on another thread can **lose** messages, a crash before the commit **reprocesses** them.
2. For important data: **`commitAsync` in the loop, `commitSync` on close/rebalance**; never commit in **`onPartitionsLost`**.
3. **`auto.offset.reset`** applies only when the group **has no offset** (or its offset has expired with retention).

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

## Follow-up questions

- **Exactly-once with a DB?** Store the offset in the same DB transaction as the result, and `seek()` to it on startup.
- **Commit per record?** Too many requests; commit per batch or on a timer.
- **Trap:** "`earliest` makes consumers re-read from the start on every restart." It only matters when there's no committed offset.
