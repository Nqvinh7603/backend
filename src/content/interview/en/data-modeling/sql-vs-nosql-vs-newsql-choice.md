---
title: "When would you choose NoSQL or NewSQL over PostgreSQL/MySQL?"
level: mid
access: pro
order: 710
subtopic: choose-database
tags: [nosql, newsql, database-choice]
posts: [chon-database-sql-nosql-newsql]
related: [acid-vs-base-cap-database, btree-lsm-columnar-storage-engines, partition-vs-sharding]
quiz:
  question: "A payment system needs SQL and multi-record transactions, but data and write volume have outgrown one node. What do you pick?"
  options:
    - "NewSQL: SQL and distributed transactions, at the cost of higher write latency"
    - "A NoSQL key-value store, since it has multi-record transactions like an RDBMS"
    - "A document store, since it keeps JOINs and transactions exactly like an RDBMS"
    - "Add RDBMS replicas, since replicas share the write load evenly"
  answer: 0
  why: "NewSQL is for exactly this case: beyond one node but still needing SQL and transactions, paid for in write latency due to consensus. NoSQL suits key lookups without multi-record transactions."
---

## Short answer

**Default to an RDBMS** for business data; **NoSQL** when queries **go by a known key** and you must exceed one node; **NewSQL** when you exceed one node but **still need transactions and SQL**.

```mermaid
flowchart TD
  A{"Beyond one node<br/>after scaling?"} -->|"not yet"| R["PostgreSQL / MySQL"]
  A -->|"yes"| B{"Need multi-row<br/>transactions + SQL?"}
  B -->|"yes"| N["NewSQL<br/>CockroachDB, TiDB, Spanner"]
  B -->|"no, key lookups"| S["NoSQL<br/>Cassandra, DynamoDB"]
```

**3 points to say:**

1. **RDBMS by default**; scale step by step (indexes, replicas, partitions) before switching.
2. **NoSQL** for known-key queries without multi-record transactions; **NewSQL** for SQL + transactions beyond one node, **paid for in write latency**.
3. Ask about the **contention level** before choosing by TPS.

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

## Follow-up questions

- **What do you state before choosing?** Access patterns, volume (QPS, GB/year), consistency needs, team skills.
- **What does using several databases cost?** Polyglot persistence costs sync (CDC), operations and on-call. "Schemaless" still has a schema; it just lives in the reading code.
- **Trap:** "NoSQL is always faster than SQL." It's fast for the queries it was designed for, slow or incapable for unplanned ones.

::::deep[How to compare "SQL vs NoSQL" meaningfully]
Because the four models above differ so much, comparing "SQL vs NoSQL" in general means little, you compare PostgreSQL with **a specific family** for **a specific query**. Real systems often use several at once (polyglot persistence): PostgreSQL for orders, Redis for caching, Elasticsearch for search.
::::
