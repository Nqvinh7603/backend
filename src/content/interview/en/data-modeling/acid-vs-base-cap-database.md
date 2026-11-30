---
title: "How does ACID differ from BASE, and what does eventual consistency look like in a product?"
level: mid
access: pro
order: 720
subtopic: choose-database
tags: [acid, cap, consistency, distributed-db]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, primary-replica-replication-lag, database-failover-backup-pitr, cap-theorem-in-system-design]
---

## Short answer

**ACID** promises each transaction is atomic, consistent, isolated and durable. **BASE** (Basically Available, Soft state, Eventually consistent) accepts that replicas **temporarily disagree** so the system always answers and scales out. When the network splits, a distributed system must choose between answering and answering only with the latest data: that is **CAP**, covered in [the CAP theorem](/en/interview/system-design/cap-theorem-in-system-design/).

## 1. How do ACID and BASE differ?

| Aspect | ACID | BASE |
|---|---|---|
| Priority | Correct and consistent | Always available, scale out |
| Replicas | Synchronous or a single node | May diverge temporarily |
| Examples | PostgreSQL, MySQL | Cassandra, DynamoDB by default |

## 2. What does eventual consistency look like in a product?

Stop writing and all replicas converge, but **with no promise of when**. Symptoms:

- You edit your profile, reload, and still see the old one.
- Like counts jump up and down.
- Two people both buy the last item.

The application must cope: **read-your-writes**, **idempotent** operations, conflict resolution (versions, last-write-wins, CRDTs), reconciliation jobs.

## 3. What does PACELC add?

CAP only covers partitions: choose A or C, where C means linearizability, not ACID's C. A single-node MySQL isn't distributed, so CAP doesn't apply; add asynchronous replicas and you've already given up C. **PACELC**: **E**lse (normal operation) you still trade **L**atency for **C**onsistency.

| System | During a partition | Normally |
|---|---|---|
| PostgreSQL + sync replica | C (if the sync replica is lost, `COMMIT` blocks waiting for its ack instead of being refused; the change is already in the primary's WAL) | Prefers C |
| Cassandra/DynamoDB default | A | Prefers L |
| CockroachDB/Spanner | C | Prefers C, paying consensus latency |

## Summary

- ACID: atomic, consistent, isolated, durable. BASE: available, tolerates temporary divergence.
- CAP: under a partition choose A or C; CAP's C is linearizability, not ACID's C.
- PACELC: normally you trade latency for consistency.

## Follow-up questions

- **Is your system CP or AP?** Answer per flow: payments CP, feeds/likes AP.
- **Trap:** treating consistency as an on/off switch. It is a spectrum: linearizable, causal, read-your-writes, eventual.
