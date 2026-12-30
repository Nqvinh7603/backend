---
title: "Choosing a database in system design: SQL, NoSQL, NewSQL, columnar and time-series"
description: "A team wants to leave PostgreSQL for Cassandra because writes are slow, then finds every request fighting over a single row. How much one machine can take, when a new database is worth it, and where reports and sensor data belong."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [database-selection, nosql, newsql, columnar, time-series, contention]
---

> **Data in system design** series: **1. Choosing a database** · [2. Sharding: shard keys and resharding](/en/posts/sharding-chon-shard-key-va-resharding)

:::summary
Most systems fit on one PostgreSQL or MySQL, so measure where it hurts before thinking about a change. If many requests update the same row, every database is equally slow and the design has to change. Add another system only for a kind of query that a relational database does badly, such as scanning hundreds of millions of rows for a report.
:::

::::sheet
### Load limits of one PostgreSQL/MySQL node
Know what one node can handle before you think about NoSQL. **Contention** means many transactions waiting to lock the same row, and it cuts write throughput sharply.

| Load (mid-range machine) | Rough limit |
| --- | --- |
| Simple reads by key | ~20,000 QPS |
| Writes, low contention | ~1,000 TPS |
| Writes, high contention | ~200 TPS |

### Why relational databases are hard to scale out
A relational database is designed for one machine, so joins and transactions get much harder across several. Many NoSQL systems split data by design and write fast with an **LSM-tree**.

- A commit across machines waits for them to agree
- Joins and foreign keys need data on the same machine
- B+tree writes cause a lot of random I/O
- Sharding needs Vitess, Citus or your own code

### Choosing a database by transactions and queries
First check whether you need transactions across several records, then choose by the main query.

```mermaid
flowchart TD
  A{"Multi-record transactions?"} -->|yes, fits one node| B["PostgreSQL / MySQL"]
  A -->|yes, beyond one node| C["NewSQL: TiDB, CockroachDB"]
  A -->|no| D{"Main query?"}
  D -->|heavy writes by key| E["Cassandra / ScyllaDB"]
  D -->|flexible attributes| F["MongoDB"]
  D -->|scan to aggregate| G["ClickHouse"]
  D -->|metrics over time| H["TimescaleDB"]
```

### ClickHouse for reports, TimescaleDB for time-series
A report scans many rows but needs only a few columns. **Column storage** reads just those columns and compresses well, but updating single rows is slow.

- Insert into ClickHouse in large batches, not row by row
- Columns with few distinct values compress very well
- A TimescaleDB hypertable splits into chunks by time
- Delete old data by dropping a chunk, almost instantly

### Choosing a fix by level of contention
When many requests update one row, neither a new database nor sharding helps, because that row still lives on one machine.

| Situation | Suggestion |
| --- | --- |
| Low contention, beyond one node | NewSQL or sharded PostgreSQL/MySQL |
| Moderate contention | One node, conditional `UPDATE` |
| Flash sale | Split stock into buckets, put Redis in front |

### Remember
- Divide peak TPS by one node's limit to estimate the node count.
- Fix queries and indexes, add cache and replicas before sharding.
- NewSQL keeps transactions across machines, with slower commits.
- With Cassandra, know the queries before designing the tables.
### Interview points
- Why are relational databases hard to scale out? → Joins and transactions need the data on one machine.
- What do you use for large revenue reports? → ClickHouse, loaded in batches.
- Does sharding help when everyone updates one stock row? → No, split the stock into several rows.
### Common mistakes
- Taking pgbench numbers as the limit instead of testing your own transaction.
- Looking only at QPS and forgetting contention.
- Inserting row by row into ClickHouse causes *too many parts* errors.
::::

A team plans to move its orders table from PostgreSQL to Cassandra because writes are slow. 50 million orders a day is about 580 per second, 2,900 at five times that in rush hour, but the slow minutes had only a few hundred. Those minutes were a flash sale, with every request waiting to update the row `product_id = 42`. Cassandra would keep that fight and lose the transaction that takes stock and creates the order.

## Read and write limits of one PostgreSQL/MySQL machine

**Ask whether requests update the same row before asking how many there are, because fighting over a row cuts writes fivefold.**

| Load on a mid-range machine | Per second, roughly |
| --- | --- |
| Reads by key | 20,000 |
| Writes | 1,000 transactions |
| Writes, everyone fighting over one row | 200 transactions |

These are cautious figures for transactions with a few statements, so run a load test with your own transaction.

## Reducing contention when many requests update one row

**With moderate contention, one conditional `UPDATE` is enough. If it still jams, split that row into several sub-rows.**

```sql
UPDATE product SET stock = stock - 1 WHERE id = 42 AND stock > 0;  -- 0 rows: sold out

-- Still jammed: split stock into 10 sub-rows, each request picks a random bucket
UPDATE product_stock SET stock = stock - 1
WHERE product_id = 42 AND bucket = ? AND stock > 0;
```

| Approach | Trade-off |
| --- | --- |
| Read the stock, calculate in Java, write it back | Avoid it: with a lock you hold it longer, without one it's easy to oversell |
| Split into 10 buckets | Up to ten requests update at once. Near the end of the stock you try a few more buckets before saying it's sold out |
| Redis in front | For even bigger crowds, to turn people away early |
| Sharding | No help, row 42 still lives entirely on one machine |

## NewSQL, Cassandra or sharding when one machine isn't enough

**Split data across machines only when fixing queries and indexes, archiving, caching, replicas and partitioning still aren't enough.**

```mermaid
flowchart TD
  B{"Need multi-record transactions?"} -->|yes| C{"Fits one node?"}
  C -->|yes| D["PostgreSQL / MySQL"]
  C -->|no| E["NewSQL or Vitess/Citus"]
  B -->|no| F{"Main query"}
  F -->|"by key, very write-heavy"| G["Cassandra"]
  F -->|"scan many rows to aggregate"| J["ClickHouse"]
  F -->|"metrics over time"| K["TimescaleDB"]
```

| Choice | Fits when | Trade-off |
| --- | --- | --- |
| Sharding with Citus or Vitess | You need multi-record transactions | Still PostgreSQL or MySQL |
| NewSQL: TiDB, CockroachDB | Same, and you want data split for you | A commit waits for a majority of machines, one or two more network round trips |
| Cassandra, ScyllaDB | Very heavy writes, always read by one key, like messages by conversation | You must know the queries first, and a new kind of search usually means a new table |

If you only need a few flexible attributes on a product, PostgreSQL's `jsonb` column is usually enough, with no MongoDB to add yet.

## ClickHouse for reports, TimescaleDB for sensor data

**ClickHouse fits reports that scan many rows. TimescaleDB fits data that is only added and then deleted when old.**

TimescaleDB is a PostgreSQL extension that cuts the table by day, so deleting old data means dropping a whole piece, almost instantly:

```sql
SELECT create_hypertable('device_metric', by_range('ts', INTERVAL '1 day'));
SELECT drop_chunks('device_metric', older_than => INTERVAL '90 days');
```

ClickHouse stores each column separately, so a report reads only the columns it needs, while PostgreSQL reads whole rows. In return it is bad at changing single rows, and data must be copied over in batches, because row-by-row inserts cause a *too many parts* error.

Every system you add needs backups, monitoring and someone who can fix it. A small team should keep everything in PostgreSQL until measurements show it isn't enough.

## Exercises

### Exercise 1: Assess a move of the ticket system to MongoDB

The AI suggests moving to MongoDB "to scale". The highest load is 300 writes per second, each booking takes a seat and creates a booking in one transaction, and there is a revenue report at the end of the day. What do you answer?

::::deep[Solution to Exercise 1]
300 writes per second is still within one machine, so there is no scaling reason yet.

Booking changes several records together, and many people fight over one seat. PostgreSQL does that well with a conditional UPDATE and short transactions. MongoDB has multi-document transactions too, but moving costs effort and brings nothing new. Run the report on a replica, and copy to ClickHouse later if the scans get heavy.

I would also say what would change my mind: measurements showing that one machine isn't enough after fixing indexes and adding a cache and replicas.
::::

### Exercise 2: Choose a database for four kinds of data

An app has (a) chat messages, written heavily and read by conversation; (b) a product catalogue where each type has its own attributes; (c) a revenue report scanning 2 years; (d) temperatures from 100,000 sensors every 10 seconds. Where do you put each?

::::deep[Solution to Exercise 2]
(a) Cassandra or ScyllaDB, partitioned by `conversation_id` plus a time window so partitions don't grow forever.

(b) PostgreSQL with a `jsonb` column. MongoDB is fine too if the team already knows it well.

(c) ClickHouse, loaded through CDC.

(d) TimescaleDB or InfluxDB. 100,000 sensors every 10 seconds is 10,000 points per second, only added, and deleted by age.

A small team should start with PostgreSQL for (b), (c) and (d) and split them out when measurements demand it.
::::

## Useful phrases for interviews

- "The bottleneck isn't the database, it's contention on a single hot row."
- "Relational databases scale up easily but scale out with a lot of effort."
- "A back-of-the-envelope estimate says one node handles this load."
- "Chat messages fit a wide-column store keyed by channel."
- "In Cassandra we do query-first modeling, one table per access pattern."
- "Columnar storage only reads the columns the query touches."
- "Low-cardinality columns compress well with run-length encoding."
- "A hypertable lets us drop a whole day of data instantly."
- "Every commit in TiDB waits for a Raft consensus round."
- "A like counter can live with eventual consistency."
