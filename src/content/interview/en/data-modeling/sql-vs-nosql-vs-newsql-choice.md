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

For business data, default to PostgreSQL or MySQL. Choose NoSQL when queries always follow a key you know in advance and one machine isn't enough. Choose NewSQL when one machine isn't enough but you still need transactions and SQL.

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

## 1. Cassandra for chat messages, PostgreSQL for orders

The chat screen needs one query: the latest 50 messages for this `channel_id`. Messages pour in and nobody JOINs them to another table, so once writes outgrow one machine, Cassandra fits.

An order is different. Reducing stock, creating the order and recording the payment must all succeed or all be undone. Next month accounting will also want a new report. PostgreSQL handles both. Sessions and OTPs expire, so keep them in Redis.

## 2. Commit latency in NewSQL

CockroachDB, TiDB and Spanner spread data over many nodes and still give you SQL and transactions. In return, each commit waits for a majority of replicas to agree: a few extra ms within a region, tens of ms across regions. Transactions fighting over the same row still have to retry, and your team has many more nodes to operate.

## 3. Choosing a database for 3,000 writes per second

If strong consistency is also required, ask where those writes land. Spread over millions of users, one good RDBMS machine may well cope, and beyond that you shard by user. If they hit a few rows, like the stock of one item on sale, more machines don't help. Then you split the hot rows or put the writes in a queue.

## Follow-up questions

- **MongoDB: embed or reference?** Embed when children are always read with the parent and are bounded. Comments keep growing, so reference them, because a document is limited to 16 MB.
- **What does running several kinds of DB cost?** You have to sync data between them, and each needs people who can operate it and be on call.
- **Trap:** Choosing NoSQL because it's said to be fast. It is fast for the queries you designed for; one new screen with a different filter may need a whole new table.
