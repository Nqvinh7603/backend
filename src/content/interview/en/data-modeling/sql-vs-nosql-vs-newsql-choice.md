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

**Default to an RDBMS** for business data that needs transactions and flexible queries; scale with indexes, replicas and partitions first. **NoSQL** when the main queries are **known up front and go by key**, you need throughput or storage beyond one node, and you don't need multi-record transactions. **NewSQL** (CockroachDB, TiDB, YugabyteDB, Spanner) when you outgrow one node but **still need transactions and SQL**, accepting slower writes.

## 1. How do you choose, by example?

| Data | Traits | Choice |
|---|---|---|
| Chat messages | Always read by `channel_id`, very write-heavy, no joins | Cassandra/ScyllaDB |
| Orders + payments | Transactions, flexible reporting | PostgreSQL |
| Catalog with per-type attributes | Read the whole document | MongoDB or PostgreSQL `jsonb` |

NoSQL isn't one kind of database but several models:

| Model | Examples | Fits |
|---|---|---|
| Key-value | Redis, DynamoDB | Sessions, OTPs, caches, counters with TTL |
| Document | MongoDB | Data read as a whole, evolving structure |
| Wide-column | Cassandra, ScyllaDB | Very heavy writes, reads by partition key |
| Graph | Neo4j | Multi-hop relationships: friend suggestions, fraud detection |

## 2. MongoDB: embed or reference?

- **Embed** when the child belongs to the parent, is always read with it and is **bounded** (addresses in a user, line items in an order): one read, atomic updates within one document.
- **Reference** when the child **grows without bound**, is shared, or is read/updated separately (comments on a post): avoid hitting the **16 MB** document limit.

Design **by query**, not by normalization.

## 3. "3,000 write TPS with strong consistency": what do you pick?

**Ask about contention first.**

- **Spread across millions of users**: a good single RDBMS node may handle it; beyond that, shard by user (Vitess/Citus), or NewSQL if you need cross-shard transactions.
- **Concentrated on a few hot rows**: more nodes won't help. Reduce contention by design: split hot rows, gate with Redis + Lua, queue.

## 4. What does NewSQL cost?

- Each commit needs **a majority of replicas to agree** (Raft/Paxos): a few ms more within a region, tens of ms across regions.
- Contended transactions **still retry**.
- Missing some PostgreSQL/MySQL features; many nodes to operate; OLAP needs a separate component.

## Summary

- RDBMS by default; climb the scaling steps before switching.
- NoSQL for known key-based queries without multi-record transactions.
- NewSQL for SQL + transactions beyond one node, paid for in latency.
- Ask about contention before choosing by TPS.

## Follow-up questions

- **What do you state before choosing?** Access patterns, volume (QPS, GB/year), consistency needs, team skills.
- **What does using several databases cost?** Polyglot persistence costs sync (CDC), operations and on-call. "Schemaless" still has a schema; it just lives in the reading code.
- **Trap:** "NoSQL is always faster than SQL." It's fast for the queries it was designed for, slow or incapable for unplanned ones.

::::deep[The four NoSQL families and the typical problem for each]
| Family | Examples | Model | Fits |
|---|---|---|---|
| Document | MongoDB, Couchbase | Nested JSON/BSON documents | Product catalogs with varying attributes, CMS content |
| Key-value | Redis, DynamoDB (also document) | Key → value | Caches, sessions, counters, leaderboards |
| Wide-column | Cassandra, ScyllaDB, HBase | Partition key + clustering key | Very heavy time-ordered writes: messages, IoT, event logs |
| Graph | Neo4j, Amazon Neptune | Nodes + edges | Mutual friends, recommendations, relationship-based fraud detection |

"NoSQL" isn't one kind of database but four very different models; comparing "SQL vs NoSQL" in general means little, you compare PostgreSQL with **a specific family** for **a specific query**. Real systems often use several at once (polyglot persistence): PostgreSQL for orders, Redis for caching, Elasticsearch for search.
::::
