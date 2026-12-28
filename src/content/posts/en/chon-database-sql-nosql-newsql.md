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
### The ceiling of one relational node
Know what one PostgreSQL/MySQL node handles before reaching for NoSQL. **Contention** (many transactions locking the same row) pulls the ceiling down hard.

| Load (mid-range machine) | Rough ceiling |
| --- | --- |
| Simple reads by key | ~20,000 QPS |
| Writes, low contention | ~1,000 TPS |
| Writes, high contention | ~200 TPS |

### Why RDBMSs scale out poorly
An RDBMS is built for one machine with **strong consistency**; splitting it loses joins and transactions. NoSQL is distributed from day one, and many write through an **LSM-tree**.

- Every commit visible everywhere at once: needs consensus
- Joins, foreign keys assume data in one place
- B+tree writes are random I/O
- No auto-sharding: the app or Vitess, Citus handle it

### Choosing a database family
Ask first: **do you need multi-record transactions**? Then pick by the main query.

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

### Columnar and time-series
OLAP scans millions of rows but few columns, so **column storage** reads only the needed columns and compresses very well. The cost: updating one row is hard.

- ClickHouse: insert in large batches, not row by row
- Bitmaps and RLE make `WHERE ... IN` very fast
- TimescaleDB: a hypertable splits into chunks by time
- Deleting old data = dropping a chunk, instant

### Choosing by contention
High contention limits the problem, not the database. **Sharding cannot save one hot row**.

| Situation | Suggestion |
| --- | --- |
| Low contention | NewSQL or sharded RDBMS |
| High contention, moderate load | One node, optimistic locking |
| Flash sale | Redis Lua, queue, stock buckets |

### Remember
- Divide peak TPS by the ceiling to get node count.
- Big table: query, index, archive, cache, replica, then shard.
- NewSQL: cross-shard ACID, paid for with consensus latency.
- NoSQL: design tables per query, accept eventual consistency.
### Interview points
- Why are RDBMSs hard to scale out? → Strong consistency, single-machine joins, random I/O, no sharding.
- What for revenue reports? → A columnar store like ClickHouse, batch inserts.
- Hot stock row: does sharding help? → No; split stock into several rows.
### Common mistakes
- Treating pgbench numbers as the real ceiling instead of real load tests.
- Choosing by "lots of QPS" and ignoring contention.
- Row-by-row inserts into ClickHouse: *too many parts* errors.
::::

The meeting had nearly decided: move the orders table from PostgreSQL to Cassandra, because it is big and writes are slow. Someone asked to measure first. 50 million orders a day is about 580 per second, and five times that at rush hour makes 2,900. That isn't small, but when the system was actually slow it was doing only a few hundred.

A closer look showed those minutes were a flash sale, and every request was waiting to update the row `product_id = 42`. On Cassandra there would still be one product 42 for everyone to fight over, and the team would lose the transaction that takes stock and creates the order together.

## How much one machine can take

For quick math on a mid-range machine, take these numbers: about 20,000 reads per second by key, about 1,000 write transactions, and only around 200 when everyone fights over one row. These are cautious figures for transactions with a few statements. A strong machine with short transactions goes much further, so run a load test with your own transaction.

What matters is the gap between the last two. It's the same machine, and whether requests collide makes a fivefold difference. So ask first whether requests touch the same row, and only then how many there are.

## Row number 42

With moderate fighting, one correct statement is enough. Don't read the value, calculate in Java and write it back, because locks are held longer and it's easy to oversell.

```sql
UPDATE product SET stock = stock - 1 WHERE id = 42 AND stock > 0;  -- 0 rows: sold out

-- Still jammed: split stock into 10 sub-rows, each request picks a random bucket
UPDATE product_stock SET stock = stock - 1
WHERE product_id = 42 AND bucket = ? AND stock > 0;
```

With ten sub-rows, ten people can update at once. The price comes near the end of the stock: one bucket is empty while another still has some, so you try a few more before saying it's sold out. With even bigger crowds, put Redis in front to turn people away early. Sharding does nothing here, because row 42 still lives entirely on one machine.

## When one machine really isn't enough

There are cheaper steps before that: fix queries and indexes, move old data out, add a cache, add replicas for reads, partition the large tables. Only after those do you reach the question in the picture.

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

If you need to change several records in one transaction, stay in the SQL world. Shard PostgreSQL or MySQL with Citus or Vitess, or use a NewSQL database such as TiDB or CockroachDB. The latter split data by themselves and still keep transactions across machines, but every commit waits for a majority of machines to agree, which costs one or two more network round trips.

If you don't need such transactions, write a lot, and always read by one key, like messages by conversation, then Cassandra or ScyllaDB fits. You have to know the queries before designing the tables, and a new way of searching usually means a new table. If all you need is a few flexible attributes on a product, PostgreSQL's `jsonb` column is usually enough, with no MongoDB to add yet.

## Reports and sensors

A two-year revenue report scans hundreds of millions of rows but uses only two or three columns. PostgreSQL stores data by row, so it has to pull up whole rows. ClickHouse stores each column separately, reads only the ones it needs and compresses them very well. It isn't made for changing single rows, and inserting one row at a time creates thousands of small parts and then a *too many parts* error. Copy data over in batches and keep the original in PostgreSQL.

Sensor data and metrics are only added, rarely changed, and deleted when old. TimescaleDB is a PostgreSQL extension that cuts the table by day, so deleting old data means dropping a whole piece, almost instantly:

```sql
SELECT create_hypertable('device_metric', by_range('ts', INTERVAL '1 day'));
SELECT drop_chunks('device_metric', older_than => INTERVAL '90 days');
```

Every system you add needs backups, monitoring, and someone who can fix it in the middle of the night. With a team of a few people I would keep everything in PostgreSQL until measurements say it no longer works.

## Exercises

### Exercise 1: Move the ticket system to MongoDB

The AI suggests moving to MongoDB "to scale". The highest load is 300 writes per second, each booking takes a seat and creates a booking in one transaction, and there is a revenue report at the end of the day. What do you answer?

::::deep[Solution to Exercise 1]
300 writes per second is still within one machine, so there is no scaling reason yet.

Booking changes several records together, and many people fight over one seat. PostgreSQL does that well with a conditional UPDATE and short transactions. MongoDB has multi-document transactions too, but moving costs effort and brings nothing new. Run the report on a replica, and copy to ClickHouse later if the scans get heavy.

I would also say what would change my mind: measurements showing that one machine isn't enough after fixing indexes and adding a cache and replicas.
::::

### Exercise 2: Four kinds of data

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
