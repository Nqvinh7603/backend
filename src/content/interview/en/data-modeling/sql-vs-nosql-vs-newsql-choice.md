---
title: "When would you choose NoSQL or NewSQL over PostgreSQL/MySQL?"
level: mid
access: pro
order: 1160
tags: [nosql, newsql, database-choice]
posts: [chon-database-sql-nosql-newsql]
related: [acid-vs-base-cap-database, btree-lsm-columnar-storage-engines, partition-vs-sharding]
---

## Short answer

Default to an RDBMS for business data that needs transactions and flexible queries, and scale with indexes, replicas and partitioning first. Choose NoSQL when the main queries are known up front and key-based, you need throughput or capacity beyond one node, and you do not need transactions across records. Choose NewSQL (CockroachDB, TiDB, YugabyteDB, Spanner) when data and write load exceed one node but you still need transactions and SQL — accepting higher write latency.

## Deep dive

### Examples

- Chat messages: always read by `channel_id`, very write-heavy, no joins → Cassandra/ScyllaDB.
- Orders + payments: transactions, flexible reporting → PostgreSQL.
- A catalog with per-type attributes, read as whole documents → MongoDB or PostgreSQL `jsonb`.

### MongoDB: embed or reference

Embed when the child belongs to the parent, is always read with it and is bounded (addresses in a user, line items in an order): one read, atomic updates within one document. Reference when the child grows without bound, is shared, or is read/updated separately (comments on a post) — avoiding documents that approach the 16 MB limit. Design for queries, not normalization.

### "3,000 write TPS with strong consistency"

Ask about contention first. Spread across millions of users: a well-tuned single RDBMS node may cope; beyond that, shard by user (Vitess/Citus) or use NewSQL if you need cross-shard transactions. Concentrated on a few hot rows: more nodes do not help; reduce contention by design (split hot rows, Redis + Lua as a gate, queuing).

### The cost of NewSQL

Each commit needs a majority of replicas (Raft/Paxos): a few ms within a region, tens of ms across regions; contended transactions still retry; feature gaps versus PostgreSQL/MySQL; multi-node operations; OLAP needs a separate component.

## Tips & follow-ups

- Senior point: state the access pattern, volume (QPS, GB/year), consistency requirements and team skills before choosing.
- Polyglot persistence has costs: syncing (CDC), operations, on-call.
- "Schema-less" still has a schema — it just lives in the reading code.
- **Common misconception:** NoSQL is always faster than SQL — it is fast for queries designed in advance, and slow or impossible for unplanned ones.
