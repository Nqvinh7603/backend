---
title: "How do Kafka transactions and exactly-once work under the hood, and why must a consumer writing to a DB still be idempotent?"
level: senior
access: pro
order: 540
subtopic: reliable-processing
tags: [kafka, transactions, exactly-once]
posts: [kafka-producer-ben-trong, idempotency-kafka-va-ipn-thanh-toan, kafka-dual-write-exactly-once-va-thu-tu]
related: [kafka-producer-no-message-loss-config, idempotent-kafka-consumer, messaging-delivery-semantics]
---

## Short answer

A **Kafka transaction** lets a producer write to **several partitions** and **commit consumer offsets** as **one atomic unit**: either all of it becomes visible to consumers with `isolation.level=read_committed`, or none of it. It builds on the idempotent producer, a **stable `transactional.id`**, a transaction coordinator and control markers in the log. **Exactly-once only holds for read-process-write flows entirely inside Kafka**; Kafka can't roll back DB writes or external API calls, so **consumers still need to be idempotent**.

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

## Summary

- A transaction bundles multi-partition writes + offset commits.
- Consumers need `read_committed`.
- `transactional.id` + epoch fence zombie producers.
- A hanging transaction blocks the LSO.
- Exactly-once only within Kafka; DBs/external APIs still need idempotency.

## Follow-up questions

- **How do you enable it in Kafka Streams?** `processing.guarantee=exactly_once_v2`, no hand-written transactions.
- **What does it cost?** Extra latency per commit interval; `read_committed` consumers lag more with long transactions. State the scope of "exactly-once" before promising it to the business.
- **Trap:** "With transactions, emails/payments happen exactly once." External side effects aren't rolled back.
