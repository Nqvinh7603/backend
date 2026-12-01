---
title: "What do at-most-once, at-least-once and exactly-once mean?"
level: junior
access: free
order: 130
subtopic: messaging-basics
tags: [delivery-semantics, reliability]
posts: [message-broker-va-cach-chon]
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
---

## Short answer

**At-most-once** can **lose** messages, **at-least-once** can **process them twice**, **exactly-once** means the final effect is **as if** each message were processed once. The default choice is **at-least-once + an idempotent consumer**.

```mermaid
flowchart TD
  M["Receive message"] --> Q{"When to commit?"}
  Q -->|"Commit first"| A["Crash: lost, at-most-once"]
  Q -->|"Process first"| B["Crash: repeated, at-least-once"]
  Q -->|"Same transaction"| C["Exactly-once"]
  B -->|"+ idempotent consumer"| D["Effectively exactly-once"]
```

**3 points to say:**

1. **At-most-once**: commit first, process later, a crash **loses** it; **at-least-once**: the reverse, a crash **repeats** it.
2. True **exactly-once** needs **state and offset in one transaction**: Kafka transactions, or storing the offset in the same DB transaction.
3. Default to **at-least-once + idempotency**; external side effects (email, payment APIs) need an **idempotency key**.

## 1. Where's the difference?

The key is **the order** of "process" and "record as processed" (offset commit / ack):

| Semantics | Order | A crash in between means |
|---|---|---|
| At-most-once | commit → process | Committed but not processed: **lost** |
| At-least-once | process → commit | Processed but not committed: **processed again** |
| Exactly-once | process + commit atomically | Both succeed or neither does |

## 2. Is it the same on the producer side?

Yes:

- **Send without retries**: may be lost.
- **Retry on timeout**: may duplicate (the broker wrote it but the ACK was lost).
- **Idempotent producer**: the broker drops duplicates caused by producer retries, per partition, within one producer session.

## 3. When is true exactly-once possible?

When **state and offsets live in one transactional system**:

- **Kafka → Kafka**: Kafka transactions (Kafka Streams `processing.guarantee=exactly_once_v2`).
- **Kafka → DB**: store the offset in **the same DB transaction** as the data.

For side effects like sending email or calling an external payment API, **no broker** guarantees exactly-once; you need **an idempotency key** at the receiver.

## 4. How do you choose by business need?

| Data | Semantics |
|---|---|
| Metrics, logs | At-most-once is acceptable |
| Orders, payments | At-least-once + idempotent |

## Follow-up questions

- **Does Kafka have exactly-once?** Within Kafka (read-process-write), yes; not for external side effects.
- **Is "exactly-once delivery" the right phrase?** Say "exactly-once processing": delivery over a network can't be guaranteed exactly once.
- **Trap:** "`enable.idempotence=true` gives end-to-end exactly-once." It only prevents duplicates from producer retries, per partition, within one producer session.
