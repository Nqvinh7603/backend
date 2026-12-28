---
title: "What do at-most-once, at-least-once and exactly-once mean?"
level: junior
access: pro
order: 130
subtopic: messaging-basics
tags: [delivery-semantics, reliability]
posts: [message-broker-va-cach-chon, rabbitmq-ack-prefetch-dlx-retry]
related: [kafka-offset-commit-strategies, idempotent-kafka-consumer, kafka-transactions-exactly-once]
quiz:
  question: "A consumer commits the offset first and processes afterward, and the process crashes mid-processing. Which semantic is this and what is the result?"
  options:
    - "At-least-once: the message is processed twice"
    - "At-most-once: that message is lost"
    - "Exactly-once: Kafka redelivers it exactly once"
    - "At-most-once: the message is processed twice"
  answer: 1
  why: "Commit first, then process is at-most-once: the offset has moved on, so nobody reprocesses after the crash. Process first, then commit is at-least-once, where a crash causes a repeat."
  wrong:
    - "At-least-once means commit after processing. Here the commit comes first, so the message is not redelivered after the crash."
    - "Once the offset is committed Kafka does not redeliver. Exactly-once needs transactions or an idempotent consumer; it is not automatic."
    - "Right name, wrong result. At-most-once means one time at most, so the message can be lost but never repeated."
---

## Short answer

At-most-once can lose messages, at-least-once can repeat them. Exactly-once means the end result looks as if each message was processed once. Default to at-least-once with an idempotent consumer, one where processing a message again gives the same result.

```mermaid
flowchart TD
  A["Commit first, process later"] -->|"crash midway"| M["At-most-once: lost"]
  B["Process first, commit later"] -->|"crash midway"| L["At-least-once: repeated"]
  L --> I["Idempotent consumer"]
  I --> E["Effectively exactly-once"]
```

**3 points to say:**

1. Commit order decides loss or repeat.
2. Default: at-least-once + idempotent.
3. Exactly-once needs offsets in the same transaction.

## 1. Commit order decides whether messages are lost or repeated

```java
consumer.commitSync();   // at-most-once: a crash on the next line loses records
process(records);

process(records);        // at-least-once: a crash before the commit repeats work
consumer.commitSync();
```

Committing tells Kafka "I have read up to here". In the first pair, if the process dies while working, the offset has already moved on, and after a restart nobody reads the unfinished part.

In the second pair it dies before committing, so Kafka redelivers and finished work is done again. For orders or money, pick the second: a duplicate can be spotted by its event id, while a skipped message is hard to even notice.

## 2. Putting the result and the offset in one transaction

For exactly-once, the result and the offset must be saved together or not at all. If you read from and write to Kafka only, use Kafka transactions. If the result lives in a DB, store the offset in that same DB transaction, then on startup read it back and `seek()` to it.

Emails and payment APIs sit outside any transaction of yours. When you call an API, send an idempotency key so the other side recognises a repeated call.

## Follow-up questions

- **Does Kafka have exactly-once?** Yes, within Kafka. External side effects aren't covered.
- **Can you call it "exactly-once delivery"?** Better to say "exactly-once processing", since nobody can guarantee a single delivery over a network.
- **Trap:** Turning on `enable.idempotence=true` and assuming duplicates are gone. It only filters duplicates from producer retries; a consumer that crashes before committing still processes again.
