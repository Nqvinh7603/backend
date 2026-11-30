---
title: "How does ACID differ from BASE, what does CAP say, and why is \"MySQL is CA\" wrong?"
level: mid
access: pro
order: 720
subtopic: choose-database
tags: [acid, cap, consistency, distributed-db]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, primary-replica-replication-lag, database-failover-backup-pitr]
---

## Short answer

**ACID** promises each transaction is atomic, consistent, isolated and durable. **BASE** (Basically Available, Soft state, Eventually consistent) accepts that replicas **temporarily disagree** so the system always answers and scales out. **CAP**: when the network partitions (**P**), a distributed system must choose to **answer (A)** or **answer only with the latest data (C)**; P isn't optional.

## 1. How do ACID and BASE differ?

| Aspect | ACID | BASE |
|---|---|---|
| Priority | Correct and consistent | Always available, scale out |
| Replicas | Synchronous or a single node | May diverge temporarily |
| Examples | PostgreSQL, MySQL | Cassandra, DynamoDB by default |

## 2. Is a single-node MySQL in the CAP triangle?

**No.** One node isn't distributed, so there's no partition to choose about. Add **asynchronous replicas** and replica reads can be stale and failover can lose writes: at that point you've **given up C**.

## 3. What does eventual consistency look like in a product?

Stop writing and all replicas converge, but **with no promise of when**. Symptoms:

- You edit your profile, reload, and still see the old one.
- Like counts jump up and down.
- Two people both buy the last item.

The application must cope: **read-your-writes**, **idempotent** operations, conflict resolution (versions, last-write-wins, CRDTs), reconciliation jobs.

## 4. Is ACID's C the same as CAP's C?

**No.**

- **ACID-C**: data satisfies constraints (FKs, CHECKs, business rules) after each transaction.
- **CAP-C**: **linearizability**, every read sees the latest write as if there were one copy.

## 5. What does PACELC add?

CAP only covers partitions. **PACELC**: **E**lse (normal operation) you still trade **L**atency for **C**onsistency.

| System | During a partition | Normally |
|---|---|---|
| PostgreSQL + sync replica | C (if the sync replica is lost, `COMMIT` blocks waiting for its ack instead of being refused; the change is already in the primary's WAL) | Prefers C |
| Cassandra/DynamoDB default | A | Prefers L |
| CockroachDB/Spanner | C | Prefers C, paying consensus latency |

## Summary

- ACID: atomic, consistent, isolated, durable. BASE: available, tolerates temporary divergence.
- CAP: under a partition choose A or C; P is a given.
- ACID's C is constraints; CAP's C is linearizability.
- PACELC: normally you trade latency for consistency.

## Follow-up questions

- **Is your system CP or AP?** Answer per flow: payments CP, feeds/likes AP.
- **What's a quorum?** Dynamo-style: `R + W > N` guarantees a read sees the latest write, e.g. Cassandra `QUORUM` is slower than `ONE`.
- **Trap:** "Pick 2 of 3" as if you could drop P. In a distributed system partitions will happen; consistency is also a spectrum (linearizable, causal, read-your-writes, eventual), not a switch.
