---
title: "How do Kafka transactions and exactly-once work under the hood, and why must a consumer writing to a DB still be idempotent?"
level: senior
access: max
order: 540
subtopic: reliable-processing
tier: extended
tags: [kafka, transactions, exactly-once]
posts: [kafka-producer-ben-trong, idempotency-kafka-va-ipn-thanh-toan, kafka-dual-write-exactly-once-va-thu-tu, spring-kafka-spring-amqp-thuc-chien]
related: [kafka-producer-no-message-loss-config, idempotent-kafka-consumer, messaging-delivery-semantics]
quiz:
  question: "A consumer reads Kafka, writes the DB, then sends to another topic inside one Kafka transaction. The transaction aborts after the DB write. What is true?"
  options:
    - "The DB rolls back too, since the Kafka transaction covers it"
    - "Nothing repeats, since this is already exactly-once"
    - "A `read_uncommitted` consumer does not see the aborted records"
    - "The DB row stays, reprocessing repeats it, so it must be idempotent"
  answer: 3
  why: "A Kafka transaction only groups partition writes and the offset commit; the DB is outside and does not roll back. Exactly-once holds only when read-process-write stays inside Kafka; `read_uncommitted` still sees aborted records."
  wrong:
    - "A Kafka transaction covers only Kafka writes and offset commits. The DB is a separate system and does not roll back with it."
    - "Exactly-once only holds when read, process and write all stay in Kafka. The DB write is outside, so it repeats on reprocessing."
    - "The reverse: `read_uncommitted` sees aborted records too. Only `read_committed` filters them out."
---

## Short answer

A **Kafka transaction** bundles **writes to many partitions + the offset commit** into one atomic unit; **`read_committed`** consumers see only committed data. Exactly-once **holds only inside Kafka**; writing a DB or calling an API **still needs idempotency**.

```mermaid
flowchart TD
  C["Read from topic A"] --> P["Process"]
  P --> W["Write topic B"]
  W --> O["Commit offset of A"]
  O --> X{"Commit transaction"}
  X -->|"abort"| R["read_committed doesn't see it"]
  P -->|"write DB"| D["DB doesn't roll back"]
```

**3 points to say:**

1. Bundles writes and the offset commit.
2. Consumers must use `read_committed`.
3. Outside Kafka you still need idempotency.

## 1. How does it work underneath?

Like a transfer within one bank: debit here, credit there, both or neither. But the bank can't unsend the text message it already sent you.

- The producer has a `transactional.id`, calls `beginTransaction`, writes, `sendOffsetsToTransaction`, then `commitTransaction`.
- The broker writes commit or abort markers into the log; `read_committed` skips aborted data, `read_uncommitted` still sees it.

## 2. How are zombie producers fenced?

An old instance considered dead keeps running. Each start with the same `transactional.id` bumps the **epoch**; the broker rejects producers with an old epoch.

## 3. Why is idempotency still needed?

- A transaction aborts after the DB write: the DB **keeps** the row, and reprocessing repeats it.
- Emails and payment APIs can't be rolled back.

## Follow-up questions

- **Lag grows on a transactional topic with no consumer errors?** A hanging transaction blocks `read_committed` readers (stuck LSO).
- **How does Kafka Streams enable it?** `processing.guarantee=exactly_once_v2`.
- **Trap:** "Turn on transactions and emails or payments happen only once." External side effects are never rolled back.
