---
title: "How do Kafka transactions and exactly-once work under the hood, and why must a consumer writing to a DB still be idempotent?"
level: senior
access: pro
order: 540
subtopic: reliable-processing
tags: [kafka, transactions, exactly-once]
posts: [kafka-producer-ben-trong, idempotency-kafka-va-ipn-thanh-toan, kafka-dual-write-exactly-once-va-thu-tu]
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
---

## Short answer

A **Kafka transaction** bundles **writes to several partitions + the consumer offset commit** into one atomic unit; a **`read_committed`** consumer sees only committed data. **Exactly-once holds only when read-process-write stays inside Kafka**; when you write to a DB or call an external API, the consumer **must still be idempotent**.

```mermaid
sequenceDiagram
  participant A as App
  participant C as Coordinator
  participant T as Output topic
  A->>C: initTransactions with transactional.id
  A->>T: beginTransaction, write results
  A->>C: sendOffsetsToTransaction
  A->>C: commitTransaction
  C->>T: Write commit marker
```

**3 points to say:**

1. A transaction bundles **multi-partition writes + the offset commit**; consumers must set **`isolation.level=read_committed`**.
2. **`transactional.id` + epoch** fence **zombie producers**; a hanging transaction **pins the LSO**, so lag grows even though the consumer is fine.
3. Exactly-once is **Kafka-only**: Kafka can't roll back a DB write or an external API call, so the consumer **must still be idempotent**.

## 1. What happens underneath?

1. **`initTransactions()`**: the coordinator assigns a PID and bumps the epoch for the `transactional.id`, aborting the previous session's unfinished transaction.
2. **`beginTransaction()`**, `send()` to partitions; the coordinator records participating partitions in `__transaction_state`.
3. **`sendOffsetsToTransaction(offsets, groupMetadata)`**: the input offsets join the transaction.
4. **`commitTransaction()`**: the coordinator writes PREPARE_COMMIT, writes COMMIT markers to each partition, then COMPLETE_COMMIT.

`read_committed` consumers read only up to the **LSO** (last stable offset) and filter out records of aborted transactions.

## 2. How are zombie producers stopped?

An old instance is considered dead (GC pause, network) but **is still alive and writing**. When the new instance calls `initTransactions()` with the same `transactional.id`, **the epoch goes up**; every request with the old epoch is rejected with `ProducerFencedException`. That's **fencing**.

## 3. Lag grows on a transactional topic with no consumer errors?

A producer **opened a transaction and hung**: the LSO is stuck, and `read_committed` consumers **can't read past it** even though the log keeps growing.

- Check with `kafka-transactions.sh describe` / `find-hanging`.
- Lower `transaction.timeout.ms` and abort the hanging transaction.

## 4. Why is idempotency still needed?

A consumer writes to PostgreSQL and crashes **before committing the offset** in the Kafka transaction: it reprocesses and **writes the DB again**. The DB isn't part of the Kafka transaction.

- Dedup by `eventId` in the DB.
- Or store the offset **in the same DB transaction**.

## Follow-up questions

- **How do you enable it in Kafka Streams?** `processing.guarantee=exactly_once_v2`, no hand-written transactions.
- **What does it cost?** Extra latency per commit interval; `read_committed` consumers lag more with long transactions. State the scope of "exactly-once" before promising it to the business.
- **Trap:** "With transactions, emails/payments happen exactly once." External side effects aren't rolled back.
