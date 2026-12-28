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

A Kafka transaction bundles writes to many partitions and the offset commit into one unit: all of it takes effect or none of it does. `read_committed` consumers see only committed data. Exactly-once holds only inside Kafka; writing a DB or calling an API still needs idempotency.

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

## 1. The transaction covers the output message and the input offset

A service reads orders from topic A, builds an invoice and writes it to topic B. If it dies after writing B but before committing the offset on A, the restart reads the same order and writes a second invoice.

A transaction closes that gap. A producer with a `transactional.id` calls `beginTransaction`, writes to B, calls `sendOffsetsToTransaction` to put A's offset in the same transaction, then `commitTransaction`. The broker writes a commit or abort marker into the log. `read_committed` consumers skip aborted records, while `read_uncommitted` (the default) still sees them.

## 2. The epoch fences off an old producer

Sometimes an instance is presumed dead, a new one takes over, and then the old one wakes up and keeps writing. When the new instance calls `initTransactions` with the same `transactional.id`, the broker bumps the epoch. From then on every write carrying the old epoch is rejected.

## 3. The database doesn't roll back with Kafka

If processing also inserts a row into PostgreSQL and the Kafka transaction then aborts, that row stays in the DB. The message is read again and inserted again. The usual guard is to store the message id under a `UNIQUE` constraint, in the same DB transaction as the business data.

A sent email or a payment API call can't be taken back either, so those need their own idempotency key.

## Follow-up questions

- **Lag grows on a transactional topic with no consumer errors?** A hanging transaction holds the LSO (last stable offset) in place, so `read_committed` readers can't move past it.
- **How does Kafka Streams enable it?** `processing.guarantee=exactly_once_v2`.
- **Trap:** If you turn on transactions and drop the duplicate check around payments, each abort and reread may charge the customer again.
