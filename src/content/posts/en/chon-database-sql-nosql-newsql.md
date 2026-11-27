---
title: "Choosing a database in system design: SQL, NoSQL, NewSQL, columnar and time-series"
description: "The limits of one relational database in numbers, why an RDBMS is hard to scale out, five NoSQL families and NewSQL scored on the same scale, columnar for OLAP, time-series for metrics, and how to choose by the level of contention."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [database-selection, nosql, newsql, columnar, time-series, contention]
---

> **Data in system design** series: **1. Choosing a database** · [2. Sharding: shard keys and resharding](/en/posts/sharding-chon-shard-key-va-resharding)

In a system design round, "which database?" often gets answered with someone's favorite product. This post follows a process instead: estimate the load, know the ceiling of one relational node, then pick a database family by data shape, queries and contention. Indexing and partitioning on a single node are in [JOINs and partitioning](/en/posts/join-algorithm-va-partition).

:::summary
- One mid-range relational node: ~20K read QPS, ~1,000 write TPS, ~200 TPS when fighting over one row.
- Big table: query, index, archive, cache, replica, and only then partition, shard, switch databases.
- RDBMS is hard to scale out: strong consistency, single-machine joins, random B+tree writes, no built-in sharding.
- NoSQL trades consistency and flexible queries for write capacity and scale.
- Columnar (ClickHouse) for reports scanning many rows and few columns; time-series (TimescaleDB) for metrics.
- High contention is a limit of the problem: switching databases won't save you.

**Picture it:** a truck (RDBMS) carries anything but is slow in traffic, a motorbike (key-value) weaves fast but carries one parcel, a tanker (columnar) carries one kind of cargo, but lots of it.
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

## 1. The ceiling of a relational database

**Key idea:** know how much one PostgreSQL/MySQL node can take before talking about NoSQL; most systems never go past it.

| Setup | Key-lookup read QPS | Write TPS, low contention | Write TPS, high contention |
| --- | --- | --- | --- |
| Mid-range machine, recent DB version | ~20,000 | ~1,000 | ~200 |
| Cloud 4 cores, 8 GB, MySQL 5.7 | ~10,000 | ~500 | even lower |

Divide peak TPS by the ceiling to get the number of nodes. Example: 50 million orders/day ≈ 580 orders/s, ×5 peak ≈ 2,900 TPS: past one node, so writes need to be split.

:::pitfall[Treating benchmark numbers as the real ceiling]{level=mid}
pgbench and sysbench report tens of thousands of TPS on simple statements; real transactions have 5–10 statements, secondary indexes, triggers and contention. Measure with real load (k6, Gatling) before you conclude you need to scale.
:::

**Big table:** measure first, then climb one step at a time: query → index → archive → cache → parallelism → primary-replica → partition/shard → a different database ([case study](/en/posts/join-algorithm-va-partition#8-case-study-what-to-do-with-a-table-thats-too-big)).

::::deep[TPS, contention and the big-table steps]
- The numbers are rough and depend on hardware and queries. **TPS** here means multi-statement business transactions in the TPC-C style (orders, payments), not a single `INSERT`.
- **Contention**: many transactions need a lock on the same row, for example all decrementing stock for one hot product.
- In an interview, dividing peak QPS/TPS by the ceiling also tells you right away that "one node is enough".
- Measuring first means: size, read/write ratio, main queries. "Parallelism" is parallel query, more workers; "query" is rewriting the query.
::::

## 2. Why an RDBMS is hard to scale out

**Key idea:** an RDBMS is designed for one machine with strong consistency; scaling out is your job, and you lose joins and transactions.

| Reason | Why |
| --- | --- |
| Strong consistency | Every commit must be visible everywhere at once; across machines that needs consensus, which is expensive |
| Monolithic design | Joins, foreign keys and transactions assume all data is in one place |
| Random I/O on writes | Every insert finds the B+tree leaf for the PK and every secondary index, then modifies the page |
| No built-in sharding | Splitting, routing and rebalancing are done by the app or by Vitess, Citus |

NoSQL is distributed from day one, with auto-sharding (MongoDB, Cassandra); many systems use an **LSM tree** to turn random writes into sequential ones.

::::deep[LSM trees and random vs sequential I/O]
An LSM tree writes to memory and a sequential log, then merges files in batches.

:::til[Random and sequential I/O differ by tens to thousands of times]{level=mid}
On an HDD, a random read costs a disk rotation (~10 ms), while a sequential read is almost free. SSDs narrow the gap, but sequential writes are still much faster and cause less wear. That's why WAL, Kafka and LSM trees all "only append to the end".
:::
::::

## 3. Five NoSQL families, NewSQL, and how to score them

**Key idea:** score every family on the same criteria, then choose by the criterion your problem needs most.

On a 1–5 star scale, as a guide:

| Family | Examples | Ease of modeling | Throughput | Availability | Consistency | Leans toward |
| --- | --- | --- | --- | --- | --- | --- |
| Relational | PostgreSQL, MySQL | 3 | 2 | 1 | 5 | reads, balanced |
| Key-value | Redis, DynamoDB | 1 | 4 | 4 | 2 | reads |
| Document | MongoDB, Couchbase | 3 | 2 | 3 | 2 | reads |
| Wide-column | Cassandra, ScyllaDB | 1 | 4 | 4 | 1 | **writes** |
| Graph | Neo4j, JanusGraph | 2 | 3 | 3 | 3 | reads |
| Time-series | TimescaleDB, InfluxDB | 2 | 4 | 2 | 3 | writes |
| NewSQL | TiDB, CockroachDB | 3 | 3 | 3 | high | balanced |

:::tradeoff[DIY RDBMS sharding, NewSQL or NoSQL]{level=senior}
| Option | Gain | Cost |
| --- | --- | --- |
| **DIY RDBMS sharding** | Keep SQL, the team knows it | Routing, resharding and cross-shard transactions are your problem |
| **NewSQL** (TiDB, CockroachDB) | Cross-shard ACID, self-sharding with Raft | 1–2 consensus rounds of latency, a new system to learn |
| **NoSQL** | Best throughput and availability | Query-first table design, eventual consistency |

Ask: "Do I need transactions across multiple records?" No → NoSQL. Yes, and it outgrows one node → NewSQL or middleware.
:::

::::deep[When NoSQL, NewSQL's limits, and middleware]
- Full scoring criteria: ease of learning, ease of modeling, throughput, availability, consistency, ecosystem, read- or write-leaning; based on common ratings, not absolute.
- Think NoSQL when you need high read/write throughput, easy horizontal scaling, do **not** need strong consistency across records, and don't need special SQL features (complex joins, constraints).
- **MongoDB**: flexible model that still needs rich queries (IoT device info, a catalog with many attributes). **ScyllaDB/Cassandra**: very write-heavy, queried by keys known in advance (messages, posts, timelines).
- **NewSQL** uses Raft: a commit happens only when a majority of nodes agree. The price: not full ANSI SQL, higher per-transaction latency than one node, weak OLAP (TiDB makes up for it with TiFlash). Near-linear scaling at low contention.
- **Middleware** (Vitess for MySQL, Citus for PostgreSQL) keeps the database you know but adds one more layer to operate.
::::

::::deep[CAP, PACELC, and why the "pick two" triangle misleads]
The CAP triangle is often drawn with MySQL on the CA edge, MongoDB/HBase on CP and Cassandra/DynamoDB on AP. In reality:

- **P is not a choice**: every distributed system will see network partitions. The right question is "during a partition, do you give up C or A?"
- A single-node database like MySQL isn't "CA"; it simply isn't distributed. Add async replicas and it becomes a system that can serve stale reads.
- Many systems are tunable per query: Cassandra with `QUORUM` is close to CP, with `ONE` it's AP; MongoDB with `writeConcern: majority` and `readConcern: majority` behaves very differently from the defaults.
- **PACELC** adds: when there is **no** partition (E, else), the system still chooses between latency (L) and consistency (C). That's the trade-off you face every day.

**Consistency in ACID is not consistency in CAP**: ACID-C means "data satisfies all constraints", CAP-C means "every read sees the latest write" (linearizability).
::::

```mermaid
flowchart TD
  A[Data problem] --> B{Need multi-record transactions?}
  B -->|Yes| C{Fits one node, replicas included?}
  C -->|Yes| D[PostgreSQL / MySQL]
  C -->|No| E[NewSQL or Vitess/Citus]
  B -->|No| F{Main query}
  F -->|By key, very write-heavy| G[Cassandra / ScyllaDB]
  F -->|By key, must be very fast| H[Redis / DynamoDB]
  F -->|Flexible, many attributes| I[MongoDB]
  F -->|Scan many rows to aggregate| J[ClickHouse]
  F -->|Metrics over time| K[TimescaleDB]
  F -->|Full-text| L[Elasticsearch]
```

## 4. Columnar storage for reporting

**Key idea:** OLAP scans millions of rows but few columns; storing by **column** means reading only the columns you need, and they compress very well.

Each column is its own file: `SELECT sum(net_price) FROM fact_sales WHERE date_key = 140102` reads two column files instead of the whole 20-column table.

| Technique | What it does |
| --- | --- |
| Bitmap per value | `WHERE product_sk IN (29, 30, 74)` = OR of three bitmaps, then count bits (popcount) |
| Run-length encoding (RLE) | A sparse bitmap compresses to "9 zeros, 1 one, the rest zeros" |

The price: changing one row inside compressed data is hard. ClickHouse recommends **inserting in large batches**, not row by row.

:::pitfall[Using ClickHouse as a transactional database]{level=senior}
Row-by-row inserts create thousands of tiny "parts", merges can't keep up: *too many parts* errors. Put ClickHouse behind Kafka or a buffer to batch writes; keep the source of truth in OLTP.
:::

::::deep[Column storage in detail]
- Row storage: one page holds complete rows. Column storage: the *i*-th value in every column file belongs to row *i*.
- Bitmaps suit low-cardinality columns such as `product_sk`: one bitmap per value, bit *i* = 1 if row *i* has that value. The CPU counts the 1 bits with a popcount instruction, extremely fast. RLE saves many times the space.
- The fix for updates: write to memory first (like an LSM memtable), then merge to disk in batches. ClickHouse batches are thousands to hundreds of thousands of rows at a time.
- `UPDATE/DELETE` in ClickHouse are background mutations that rewrite whole parts.
::::

## 5. Time-series and search

**Key idea:** time-stamped, append-only data deleted by age fits a time-series database; searching by text fits a search engine.

**TimescaleDB** (a PostgreSQL extension) splits a **hypertable** into **chunks** by time (say 1 day), optionally by `device_id`.

| Benefit | Why |
| --- | --- |
| Fast inserts | Always land in the newest chunk; the index is small and fits in RAM |
| Instant deletes of old data | Drop a chunk, no `DELETE` row by row |
| Compression, rollups | Old chunks compressed by column; continuous aggregates update themselves |

**Elasticsearch** is fast thanks to an inverted index (term → list of documents), see [Elasticsearch indexing basics](/en/posts/elasticsearch-indexing-co-ban).

:::tradeoff[TimescaleDB or InfluxDB/Prometheus]{level=mid}
| | TimescaleDB | InfluxDB/Prometheus |
| --- | --- | --- |
| Strong at | Still PostgreSQL: SQL, joins with the device table, familiar backups | Writing and compressing metrics |
| Weak at | Lower write throughput than a specialized system | Own query language, hard to join with business data |
| Use for | IoT data that must join with business data | Infrastructure metrics (Prometheus) |
:::

::::deep[Faster time-series writes and why Elasticsearch is fast]
- Write-heavy workloads: batch in memory, commit in batches, write in parallel with several workers.
- `synchronous_commit = off`: the commit returns before the WAL hits disk; a crash loses at most a few hundred ms of data, but nothing gets corrupted. Use it only for data where losing a little is fine, like metrics.
- Elasticsearch also runs in parallel across many shards/segments, relies on the filesystem cache, and uses relevance scoring for early termination.
::::

## 6. Choosing by contention

**Key idea:** even when both "need strong consistency", the answer differs completely depending on whether requests fight over the same row.

| Concurrency / contention | Suggestion |
| --- | --- |
| High / **low** (each user edits their own data) | NewSQL (TiDB) or a sharded RDBMS: TPS grows almost linearly |
| Moderate / **high** (holding seats, decrementing stock) | One node + [optimistic locking](/en/posts/optimistic-va-pessimistic-locking) / conditional updates, short transactions |
| **Very high** / high (flash sale) | Decrement stock with Redis Lua, queue, split into "buckets", write to the DB asynchronously |

:::pitfall[Sharding to rescue one hot row]{level=senior}
Every flash-sale request updates the row `product_id = 42`; shard by `product_id` and that row still lives on **one** shard. Reduce contention by design: split the stock into N sub-rows, batch requests in memory, or put Redis in front as a gate.
:::

## Remember

- [ ] One node's ceiling: ~20K read QPS, ~1,000 / ~200 write TPS; divide peak to get the node count.
- [ ] Big table: query, index, archive, cache, replica before sharding.
- [ ] Four reasons an RDBMS is hard to scale out; LSM trees help NoSQL write fast.
- [ ] Pick a family for: chat, catalog, revenue reports, device metrics, product search.
- [ ] Columnar is fast for OLAP, slow for updates; batch ClickHouse inserts.
- [ ] Three contention cases and their answers; sharding won't save a hot row.

Further reading for the AI era: [RAG with PostgreSQL and pgvector](/en/posts/rag-postgresql-pgvector), when pgvector in the main database is enough and when you need a separate vector DB.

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
