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
  wrong:
    - "ACID's C is about constraints and invariants in one database. CAP's C is about replicas all returning the latest data."
    - "Running transactions in parallel safely is isolation, the I in ACID, not CAP's C."
    - "Scaling out is scalability, which CAP has no letter for. The three are consistency, availability and partition tolerance."
---

## Short answer

**ACID**: each transaction is all-or-nothing, consistent, isolated, durable. **BASE**: replicas may **drift temporarily** so the system always serves and scales out. Distributed systems trade off by **CAP/PACELC**.

```mermaid
flowchart TD
  Q["Distributed system"] --> P{"Network partitioned?"}
  P -->|"yes"| CA["Choose C or A"]
  P -->|"no"| LC["Choose latency<br/>or consistency"]
  CA --> X["CAP"]
  LC --> Y["PACELC"]
```

**3 points to say:**

1. BASE: drift for a while, then converge.
2. CAP's C is not ACID's C.
3. Pick CP or AP per flow.

## 1. How do ACID and BASE differ?

Like a savings book and a class noticeboard: the savings book must be right to the cent immediately (ACID); the noticeboard can lag a few minutes (BASE).

| Criterion | ACID | BASE |
|---|---|---|
| Priority | correct, consistent | always serving, scale out |
| Replicas | synchronous or one node | may drift temporarily |
| Examples | PostgreSQL, MySQL | Cassandra, DynamoDB |

## 2. What does eventual consistency look like?

Stop writing and replicas become identical, but **with no promise of when**:
- you edit your profile, reload, and still see the old one;
- like counts jump up and down.

The app handles it: read from the primary after writing (read-your-writes), idempotent operations, reconciliation jobs.

## 3. What do CAP and PACELC say?

- **CAP**: during a network partition, choose **A** (still answer, maybe stale) or **C** (refuse rather than be wrong). This C means "every read sees the latest write", unlike ACID's C (keeping data constraints).
- **PACELC**: even normally you choose **fast** or **consistent**. Cassandra favours speed; Spanner and CockroachDB favour consistency, paying in latency.

## Follow-up questions

- **Is your system CP or AP?** Per flow: payments CP, feed/likes AP.
- **Is single-node MySQL part of CAP?** No, it isn't distributed; add an async replica and stale reads become possible.
- **Trap:** treating consistency as an on/off switch. It's a spectrum: strongest, causal, read-your-writes, eventual.
