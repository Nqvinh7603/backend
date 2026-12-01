---
title: "How does ACID differ from BASE, and what does eventual consistency look like in a product?"
level: mid
access: pro
order: 720
subtopic: choose-database
tags: [acid, cap, consistency, distributed-db]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, primary-replica-replication-lag, database-failover-backup-pitr, cap-theorem-in-system-design]
quiz:
  question: "In the CAP theorem, what does C (consistency) mean?"
  options:
    - "The same as ACID's C: data always satisfies every constraint and business rule"
    - "Linearizability: every read sees the latest write as if there were a single copy"
    - "Concurrency: the system runs many transactions in parallel safely"
    - "Capacity: the system scales out when new nodes are added"
  answer: 1
  why: "CAP's C is linearizability across replicas, unlike ACID's C (keeping constraints and business invariants). Confusing the two Cs is a common mistake when discussing CAP."
---

## Short answer

**ACID** promises each transaction is atomic, consistent, isolated and durable; **BASE** accepts replicas being **temporarily out of sync** so the system always serves and scales out. Distributed systems trade off by **CAP/PACELC**.

```mermaid
flowchart TD
  Q["Distributed system"] --> P{"Network partitioned?"}
  P -->|"yes"| CA["Choose C or A"]
  P -->|"no"| LC["Choose latency<br/>or consistency"]
  CA --> X["CAP"]
  LC --> Y["PACELC"]
```

**3 points to say:**

1. **ACID**: atomic, consistent, isolated, durable; **BASE**: always available, accepts **temporary divergence** then converges (eventual consistency).
2. **CAP**: during a partition choose A or C; CAP's C is **linearizability**, not ACID's C.
3. **PACELC**: even without a partition you still trade **latency** for **consistency**.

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

## Follow-up questions

- **Is your system CP or AP?** Answer per flow: payments CP, feeds/likes AP.
- **Trap:** treating consistency as an on/off switch. It is a spectrum: linearizable, causal, read-your-writes, eventual.
