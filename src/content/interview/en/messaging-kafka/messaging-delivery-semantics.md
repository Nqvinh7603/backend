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

**At-most-once** may **lose** messages, **at-least-once** may **repeat** them, and **exactly-once** means the end result is **as if** each message was processed once. The default choice is **at-least-once + an idempotent consumer**.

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

## 1. How do they differ?

Like crossing names off a call list: cross off first, then call, and if the line drops that person is never called (lost). Call first, then cross off, and if you forget you call twice (repeated).

| Semantics | How | On crash |
|---|---|---|
| At-most-once | commit, then process | lost |
| At-least-once | process, then commit | repeated |
| Exactly-once | state + offset in one transaction | one effect |

## 2. When is exactly-once achievable?

- **Kafka transactions**: read, process and write entirely within Kafka.
- Store the **offset in the same DB transaction** as the result, and read it from the DB on startup.

## 3. What about external side effects?

Emails and payment APIs aren't in any of your transactions: send an **idempotency key** so the other side deduplicates.

## Follow-up questions

- **Does Kafka have exactly-once?** Yes within Kafka, not for external side effects.
- **Is "exactly-once delivery" the right phrase?** Say "exactly-once processing": delivery over a network can't be guaranteed exactly once.
- **Trap:** "`enable.idempotence=true` gives end-to-end exactly-once." It only prevents duplicates from producer retries.
