---
title: "How do Kafka transactions and exactly-once work under the hood, and why must a consumer writing to a DB still be idempotent?"
level: senior
access: pro
order: 200
tags: [kafka, transactions, exactly-once]
posts: [kafka-producer-ben-trong, idempotency-kafka-va-ipn-thanh-toan, kafka-dual-write-exactly-once-va-thu-tu]
related: [kafka-producer-no-message-loss-config, idempotent-kafka-consumer, messaging-delivery-semantics]
---

## Short answer

Kafka transactions let a producer write to several partitions and commit consumer offsets as one atomic unit: either everything becomes visible to consumers with `isolation.level=read_committed`, or nothing does. They build on the idempotent producer, a stable `transactional.id`, a transaction coordinator and control markers in the log. Exactly-once only holds for read-process-write flows entirely inside Kafka; when the side effect is a DB write or an external API call, Kafka cannot roll it back, so the consumer must still be idempotent.

## Deep dive

### The flow

1. `initTransactions()`: the coordinator assigns a PID and bumps the epoch for the `transactional.id`, aborting any unfinished transaction from the previous session.
2. `beginTransaction()`, `send()` to partitions; the coordinator records the participating partitions in `__transaction_state`.
3. `sendOffsetsToTransaction(offsets, groupMetadata)`: the input offsets join the transaction.
4. `commitTransaction()`: the coordinator writes PREPARE_COMMIT, then COMMIT markers to each partition, and finally COMPLETE_COMMIT.

A `read_committed` consumer reads only up to the LSO (last stable offset) and filters out records from aborted transactions.

### Zombie producers

An old instance is considered dead (GC pause, network) but is still alive and keeps writing. When the new instance calls `initTransactions()` with the same `transactional.id`, the epoch goes up; any request with the old epoch is rejected with `ProducerFencedException`. That is fencing.

### Lag grows on a transactional topic with no consumer errors

A producer opened a transaction and hung, never committing or aborting: the LSO is stuck, so `read_committed` consumers cannot read past it even as the log grows. Check with `kafka-transactions.sh describe`/`find-hanging`, lower `transaction.timeout.ms`, and abort the hanging transaction.

### Why idempotency is still needed

If the consumer writes to PostgreSQL and crashes before the offset commit in the Kafka transaction, it will reprocess and write to the DB again. The DB is not part of the Kafka transaction. Fix: dedupe by `eventId` in the DB, or store offsets in the same DB transaction.

## Tips & follow-ups

- Kafka Streams enables it with `processing.guarantee=exactly_once_v2`; no hand-written transactions needed.
- Cost: added latency per commit interval, and `read_committed` consumers slow down with long transactions.
- Senior point: state the scope of "exactly-once" before promising it to the business.
- **Common misconception:** turning on transactions makes emails/payments happen only once. External side effects are not rolled back.
