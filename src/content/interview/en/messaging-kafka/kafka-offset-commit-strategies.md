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
  wrong:
    - "Auto-commit runs on a timer inside `poll()`, not after processing. Here the offset is committed, so the records are not redelivered."
    - "Auto-commit knows nothing about the thread pool. It commits whatever `poll()` has returned."
    - "`auto.offset.reset` only applies when the group has no valid offset. Here one is committed, so the consumer resumes from it."
---

## Short answer

**Auto-commit** periodically commits whatever `poll()` returned, **without knowing if processing finished**, so messages can be lost or repeated. For important data: **disable auto-commit and commit after processing**.

```mermaid
flowchart TD
  P["poll"] --> X["Finish processing the batch"]
  X --> C["commitAsync"]
  C --> P
  R["Rebalance or close"] --> S["commitSync what is done"]
```

**3 points to say:**

1. Auto-commit doesn't know if work finished.
2. Commit manually after processing.
3. `auto.offset.reset` only applies without an offset.

## 1. When is auto-commit dangerous?

Like marking "delivered" as soon as goods are loaded on the truck: if the truck breaks down, the goods are lost while the book says delivered.

- Records handed to a **thread pool**, then auto-commit runs: a crash then means records **committed but never processed**, lost.
- Processed but crashed before the next commit: records are **processed again**.

Auto-commit is fine only when processing is synchronous inside the `poll()` loop and repeats are acceptable.

## 2. What does manual commit look like?

```java
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    process(records);          // finish everything, then commit
    consumer.commitAsync();
}
// on close or partition revocation: commitSync() what was processed
```

Don't commit in `onPartitionsLost`: the partitions already belong to another consumer.

## 3. What should `auto.offset.reset` be?

It only applies when the group **has no offset** (or it expired): `earliest` reads from the start, `latest` reads only new messages.

## Follow-up questions

- **Commit every record?** Too many requests; commit per batch or per interval.
- **Exactly-once with a DB?** Store the offset in the same DB transaction as the result and `seek()` to it on startup.
- **Trap:** "`earliest` re-reads from the start on every restart." It only applies when no offset has been committed.
