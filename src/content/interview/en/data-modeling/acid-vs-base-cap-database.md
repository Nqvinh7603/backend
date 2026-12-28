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

ACID keeps each transaction whole and within the rules. BASE lets replicas drift for a while so the system can always serve. Distributed systems choose between the two directions along CAP and PACELC.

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

## 1. When to use ACID and when to use BASE

A transfer is two `UPDATE` statements: take from wallet A, add to wallet B. If the second fails, the first has to be undone, so this belongs in an ACID transaction on PostgreSQL or MySQL.

A like that shows up a few seconds late costs nobody anything. Cassandra or DynamoDB accepts the write and copies it to the replicas later. In return, adding machines is easy. Default to ACID, and move only the flows that really need the scale and can live with old numbers.

## 2. Eventual consistency and stale reads

A user edits their profile, reloads and sees the old name. The write went to one replica and the reload hit another that hasn't caught up. Eventual consistency only promises that replicas become identical once writes stop, with no promise of when. The usual fix is to let the person who just edited read from the primary.

## 3. CAP and PACELC: consistency, availability or latency

CAP is about the network between two replicas breaking. Choose A and you still answer, maybe with old data. Choose C and you refuse, because C demands that every read sees the latest write, as if there were a single copy (linearizability). ACID's C is a different matter: data always satisfies its constraints.

PACELC adds that you choose even on a healthy network. Cassandra leans towards speed by default; Spanner and CockroachDB lean towards consistency and accept extra latency.

## Follow-up questions

- **Is your system CP or AP?** It depends on the flow: payments CP, feed and likes AP.
- **Is single-node MySQL part of CAP?** No, it isn't distributed.
- **Trap:** Treat consistency as an on/off switch and you'll pay for more than you need. Between strongest and eventual sit causal and read-your-writes, which are enough for many screens.
