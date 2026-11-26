---
title: "How does ACID differ from BASE, what does CAP say, and why is \"MySQL is CA\" wrong?"
level: senior
access: pro
order: 1230
tags: [acid, cap, consistency, distributed-db]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, primary-replica-replication-lag, database-failover-backup-pitr]
---

## Short answer

ACID promises each transaction is atomic, consistent, isolated and durable. BASE (Basically Available, Soft state, Eventually consistent) accepts temporarily diverging replicas to stay available and scale out. CAP says: when the network partitions (P), a distributed system must choose between answering (A) and answering only with the latest value (C); P is not optional. A single-node MySQL is not distributed, so it is not in the triangle at all; add async replicas and replica reads can be stale and failover can lose writes — so it is no longer C.

## Deep dive

### Eventual consistency in practice

If writes stop, all replicas converge — with no promise of when. Symptoms: you edit your profile, reload and see the old version; like counts jump up and down; two people both buy the last item. The application has to cope: read-your-writes, idempotent operations, conflict resolution (versions, last-write-wins, CRDTs) and reconciliation jobs.

### The C in ACID is not the C in CAP

- ACID-C: data satisfies constraints (FKs, CHECKs, business rules) after each transaction.
- CAP-C: linearizability — every read sees the latest write as if there were a single copy.

### PACELC

CAP only covers partitions. PACELC adds: **E**lse (normal operation) you still trade **L**atency for **C**onsistency. Example: Cassandra with `QUORUM` reads/writes (R + W > N) reads the latest value but is slower than `ONE`; Spanner/CockroachDB choose C and pay with consensus latency.

| System | During partition | Normal operation |
|---|---|---|
| PostgreSQL + sync replica | C (refuses writes if the sync replica is lost) | favors C |
| Cassandra/DynamoDB defaults | A | favors L |
| CockroachDB/Spanner | C | favors C |

## Tips & follow-ups

- Follow-up: "Is your system CP or AP?" — answer per flow: payments CP, feeds/likes AP.
- Senior point: consistency is a spectrum (linearizable, sequential, causal, read-your-writes, eventual), not a switch.
- Mention quorums `R + W > N` when discussing Dynamo-style stores.
- **Common misconception:** "pick 2 of 3" as if you could drop P — in a distributed system partitions will happen.
