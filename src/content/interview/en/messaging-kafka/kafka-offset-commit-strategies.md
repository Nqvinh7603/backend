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

Auto-commit runs on a timer and doesn't know whether records have been processed, so messages can be lost or repeated. For data that matters, turn it off and commit yourself after processing.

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

## 1. Auto-commit can lose records in a thread pool

`poll()` returns 500 records, the code hands them all to a thread pool and goes back to `poll()`. Once the interval is up (5 seconds by default), that call commits all 500. The pool has finished 200 when the service crashes. After the restart the consumer reads from record 501, and nobody processes the other 300.

If you finish everything before the next `poll()`, auto-commit loses nothing and can only repeat work after a crash before the next commit. When repeats are acceptable, that setup is fine.

## 2. Committing manually after processing

```java
while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    process(records);          // finish everything, then commit
    consumer.commitAsync();
}
// on close or partition revocation: commitSync() what was processed
```

`commitAsync()` doesn't make the loop wait. If one commit fails the next one covers it, so you only need `commitSync()` on close or when partitions are revoked. Don't commit in `onPartitionsLost`, because the partitions may already belong to another consumer.

## 3. `auto.offset.reset` when a group has no offset

Kafka only looks at `auto.offset.reset` when a group runs for the first time and has no offset: `earliest` reads from the oldest record still kept, `latest` takes new records only. The same happens when a committed offset has expired or points at deleted records. If missing data is unacceptable, choose `earliest`.

## Follow-up questions

- **Should you commit every record?** Usually not, it costs too many requests. Commit per batch or per interval.
- **What about exactly-once with a DB?** Store the offset in the same transaction as the result and `seek()` to it on startup.
- **Trap:** Believing `earliest` rereads everything on each restart. Once the group has an offset the setting is ignored; to reread you must reset the offset.
