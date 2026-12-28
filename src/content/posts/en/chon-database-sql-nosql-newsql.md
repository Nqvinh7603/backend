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

The meeting had nearly decided: move the orders table from PostgreSQL to Cassandra, because it is big and writes are slow. Someone asked to measure first. 50 million orders a day is about 580 per second, and five times that at rush hour makes 2,900. That isn't small, but when the system was actually slow it was doing only a few hundred.

A closer look showed those minutes were a flash sale, and every request was waiting to update the row `product_id = 42`. On Cassandra there would still be one product 42 for everyone to fight over, and the team would lose the transaction that takes stock and creates the order together.

## Read and write limits of one PostgreSQL/MySQL machine

For quick math on a mid-range machine, take these numbers: about 20,000 reads per second by key, about 1,000 write transactions, and only around 200 when everyone fights over one row. These are cautious figures for transactions with a few statements. A strong machine with short transactions can handle much more, so run a load test with your own transaction.

What matters is the gap between the last two. It's the same machine, and whether requests collide makes a fivefold difference. So ask first whether requests touch the same row, and only then how many there are.

## Reducing contention when many requests update one row

If a moderate number of requests compete for row 42, one conditional `UPDATE` is enough. Don't read the stock, calculate in Java and write it back. With a lock you hold it longer, and without one it's easy to oversell.

```sql
UPDATE product SET stock = stock - 1 WHERE id = 42 AND stock > 0;  -- 0 rows: sold out

-- Still jammed: split stock into 10 sub-rows, each request picks a random bucket
UPDATE product_stock SET stock = stock - 1
WHERE product_id = 42 AND bucket = ? AND stock > 0;
```

With ten sub-rows, up to ten requests can update at once. The drawback shows near the end of the stock: one bucket is empty while another still has some, so you try a few more before saying it's sold out. With even bigger crowds, put Redis in front to turn people away early. Sharding does nothing here, because row 42 still lives entirely on one machine.

## NewSQL, Cassandra or sharding when one machine isn't enough

There are cheaper steps before splitting data across machines: fix queries and indexes, move old data out, add a cache, add replicas for reads, partition the large tables. If that still isn't enough, choose with the diagram below.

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

If you need to change several records in one transaction, stay with a SQL database. You can shard PostgreSQL or MySQL with Citus or Vitess, or use a NewSQL database such as TiDB or CockroachDB. The latter split data by themselves and still keep transactions across machines, but every commit waits for a majority of machines to agree, which costs one or two more network round trips.

If you don't need such transactions, write a lot, and always read by one key, like messages by conversation, then Cassandra or ScyllaDB fits. You have to know the queries before designing the tables, and a new way of searching usually means a new table. If all you need is a few flexible attributes on a product, PostgreSQL's `jsonb` column is usually enough, with no MongoDB to add yet.

## ClickHouse for reports, TimescaleDB for sensor data

A two-year revenue report scans hundreds of millions of rows but uses only two or three columns. PostgreSQL stores data by row, so it has to pull up whole rows. ClickHouse stores each column separately, reads only the ones it needs and compresses them very well. It isn't made for changing single rows, and inserting one row at a time creates thousands of small parts and then a *too many parts* error. Copy data over in batches and keep the original in PostgreSQL.

Sensor data and metrics are only added, rarely changed, and deleted when old. TimescaleDB is a PostgreSQL extension that cuts the table by day, so deleting old data means dropping a whole piece, almost instantly:

```sql
SELECT create_hypertable('device_metric', by_range('ts', INTERVAL '1 day'));
SELECT drop_chunks('device_metric', older_than => INTERVAL '90 days');
```

Every system you add needs backups, monitoring, and someone who can fix it when it fails. With a team of a few people I would keep everything in PostgreSQL until measurements say it no longer works.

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
