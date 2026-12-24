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
  wrong:
    - "Key-value stores usually give up multi-record transactions in exchange for scale; they fit reads and writes by single key."
    - "A document store does not JOIN like an RDBMS; it fits data packed into one document, read and written by key."
    - "Replicas only share the read load. Every write still goes through one primary and is then copied over."
---

## Short answer

**Default to an RDBMS** (PostgreSQL, MySQL) for business data. **NoSQL** when queries **follow a known key** and you need to go beyond one machine. **NewSQL** when you go beyond one machine but **still need transactions and SQL**.

```mermaid
flowchart TD
  A{"Beyond one node<br/>after scaling?"} -->|"not yet"| R["PostgreSQL / MySQL"]
  A -->|"yes"| B{"Need multi-row<br/>transactions + SQL?"}
  B -->|"yes"| N["NewSQL<br/>CockroachDB, TiDB, Spanner"]
  B -->|"no, key lookups"| S["NoSQL<br/>Cassandra, DynamoDB"]
```

**3 points to say:**

1. RDBMS is the default.
2. NoSQL for key-based queries.
3. NewSQL pays in write latency.

## 1. How do you choose, by example?

Like choosing vehicles: a lorry carries anything (RDBMS); a specialised vehicle is fast on one route (NoSQL); a convoy of lorries carries a lot but must wait for each other (NewSQL).

| Data | Traits | Choice |
|---|---|---|
| chat messages | always read by `channel_id`, very write-heavy | Cassandra |
| orders, payments | transactions, flexible reporting | PostgreSQL |
| sessions, OTPs, counters | by key, with expiry | Redis |

## 2. What does NewSQL cost?

- Each commit needs **a majority of replicas to agree**: a few ms within a region, tens of ms across regions.
- Contended transactions still have to retry.
- Operating many nodes.

## 3. "3,000 writes per second, strong consistency": what do you pick?

**Ask about contention first.**
- **Spread across millions of users**: one good RDBMS machine may cope; beyond that, shard by user.
- **Concentrated on a few hot rows**: more machines don't help; split the hot rows or queue.

## Follow-up questions

- **MongoDB: embed or reference?** Embed when children are always read with the parent and bounded; reference when they grow forever (comments), avoiding the 16 MB limit.
- **What does using several DB types cost?** Data sync, operations and on-call all multiply.
- **Trap:** "NoSQL is always faster than SQL." It's fast for queries designed upfront, slow or impossible for unplanned ones.
