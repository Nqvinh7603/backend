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

In a system design round, "which database?" often gets answered with someone's favorite product. This post gives a process instead: estimate the load, know the ceiling of one relational node, then pick a database family by data shape, queries and contention. Indexing and partitioning on a single node are covered in [JOINs and partitioning](/en/posts/join-algorithm-va-partition).

:::summary
- Rough ceiling of a mid-range relational node: ~20K QPS for simple reads, ~1,000 TPS of writes at low contention, ~200 TPS when many requests fight over one row.
- A big table: climb step by step from query, index, archive, cache and replica, and only then partition, shard or switch databases.
- An RDBMS is hard to scale out because of strong consistency, joins on one machine, B+tree writes being random I/O, and no built-in sharding.
- NoSQL trades consistency and flexible queries for write throughput and scale: key-value, document, wide-column, graph, time-series.
- Columnar (ClickHouse) for reports that scan many rows and few columns; time-series (TimescaleDB) for metrics over time.
- Trap #1: choosing by "lots of QPS" and forgetting contention. If many writers hit the same row, switching databases won't save you.

**Picture it:** choosing a database is like choosing a vehicle. A truck (RDBMS) carries anything but crawls in traffic, a motorbike (key-value) weaves through fast but carries one parcel, and a tanker (columnar) carries only one kind of cargo, but a huge amount of it.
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

**Key idea:** before talking about NoSQL or sharding, know how much one PostgreSQL/MySQL node can take. Most systems never go past it.

Numbers for estimating (rough, they depend on hardware and queries):

| Setup | Key-lookup read QPS | Write TPS, low contention | Write TPS, high contention |
| --- | --- | --- | --- |
| Mid-range machine, recent DB version | ~20,000 | ~1,000 | ~200 |
| Cloud 4 cores, 8 GB, MySQL 5.7 | ~10,000 | ~500 | even lower |

Here **TPS** means multi-statement business transactions in the TPC-C style (orders, payments), not a single `INSERT`. **Contention** means many transactions need a lock on the same row, for example all decrementing stock for one hot product.

How to use it in an interview: work out peak QPS/TPS from the requirements, divide by the ceiling, and you get the number of nodes, or you know right away that "one node is enough". Example: 50 million orders/day ≈ 580 orders/s on average; with a ×5 peak that's ≈ 2,900 TPS. That's past one node, so writes need to be split.

:::pitfall[Treating benchmark numbers as the real ceiling]{level=mid}
pgbench or sysbench on simple statements report tens of thousands of TPS, but real transactions have 5–10 statements, secondary indexes, triggers and contention. Use the rough numbers above to estimate, then measure with real load (k6, Gatling) before you conclude you need to scale.
:::

**What to do with a big table:** measure first (size, read/write ratio, main queries), then climb one step at a time: rewrite the query → index → archive old data → cache → use parallelism (parallel query, more workers) → primary-replica → partition/shard → a different database. Each step and a case study are in [JOINs and partitioning](/en/posts/join-algorithm-va-partition#8-case-study-what-to-do-with-a-table-thats-too-big).

## 2. Why an RDBMS is hard to scale out

**Key idea:** an RDBMS is designed for one machine with strong consistency. Scaling out is your job, and you lose exactly what makes it easy to use (joins, transactions).

| Reason | Short explanation |
| --- | --- |
| Strong consistency | Every commit must be visible to every later reader right away; across many machines that needs consensus, which is expensive. |
| Monolithic design | Joins, foreign keys and transactions assume all data is in one place. Split it and you lose them. |
| Random I/O on writes | Every insert has to find the right B+tree leaf (for the PK and every secondary index) and modify the page, which means many random reads and writes. |
| No built-in sharding | Splitting data, routing and rebalancing are done by the application or by middleware (Vitess, Citus). |

NoSQL goes the other way: distributed from day one. Many systems use an **LSM tree** (write to memory and a sequential log, then merge files in batches) to turn random writes into sequential ones, and they ship with auto-sharding (MongoDB, Cassandra).

:::til[Random and sequential I/O differ by tens to thousands of times]{level=mid}
On an HDD, a random read costs a disk rotation (~10 ms), while a sequential read is almost free. SSDs narrow the gap, but sequential writes are still much faster and cause less wear. That's why WAL, Kafka and LSM trees all "only append to the end".
:::

## 3. Five NoSQL families, NewSQL, and how to score them

**Key idea:** score every family on the same criteria (ease of learning, ease of modeling, throughput, availability, consistency, ecosystem, read- or write-leaning), then choose by the criterion your problem needs most.

On a 1–5 star scale, based on common ratings (a guide, not absolute):

| Family | Examples | Ease of modeling | Throughput | Availability | Consistency | Leans toward |
| --- | --- | --- | --- | --- | --- | --- |
| Relational | PostgreSQL, MySQL | 3 | 2 | 1 | 5 | reads, balanced |
| Key-value | Redis, DynamoDB | 1 | 4 | 4 | 2 | reads |
| Document | MongoDB, Couchbase | 3 | 2 | 3 | 2 | reads |
| Wide-column | Cassandra, ScyllaDB | 1 | 4 | 4 | 1 | **writes** |
| Graph | Neo4j, JanusGraph | 2 | 3 | 3 | 3 | reads |
| Time-series | TimescaleDB, InfluxDB | 2 | 4 | 2 | 3 | writes |
| NewSQL | TiDB, CockroachDB | 3 | 3 | 3 | high | balanced |

When to think about NoSQL: you need high read/write throughput, you need easy horizontal scaling, you do **not** need strong consistency across records, and you don't need special SQL features (complex joins, constraints). Two common choices:

- **MongoDB** when the data model is flexible and you still need rich queries: IoT device info, a product catalog with many attributes.
- **ScyllaDB/Cassandra** when you write a lot and query by keys known in advance: messages, posts, timelines.

**NewSQL** (TiDB, CockroachDB) keeps SQL and ACID transactions but shards and replicates itself with Raft (a consensus algorithm: a commit happens only when a majority of nodes agree). The price: not full ANSI SQL, higher latency per transaction than one node because of consensus, and weak OLAP (TiDB makes up for it with TiFlash). **Middleware** (Vitess for MySQL, Citus for PostgreSQL) keeps the database you know but adds one more layer to operate.

:::tradeoff[DIY RDBMS sharding, NewSQL or NoSQL]{level=senior}
- **DIY RDBMS sharding**: you keep SQL and the team already knows it, but routing, resharding and cross-shard transactions are your problem.
- **NewSQL**: cross-shard transactions out of the box, near-linear scaling at low contention; in exchange, higher latency (1–2 consensus rounds) and the team has to learn to run a new system.
- **NoSQL**: the best throughput and availability, but you design tables around queries (query-first) and accept eventual consistency.
- Decide with one question: "Do I need transactions across multiple records?" No → NoSQL. Yes, and the data outgrows one node → NewSQL or middleware.
:::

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

**Key idea:** OLAP (analytics: scan millions of rows, need only a few columns) runs fast when data is stored by **column** instead of by row, because you read only the columns you need and they compress very well.

Row storage: one page holds complete rows. Column storage: each column is its own file, and the *i*-th value in every file belongs to row *i*. The query `SELECT sum(net_price) FROM fact_sales WHERE date_key = 140102` reads two column files instead of the whole 20-column table.

Two techniques make it fast:

- **Bitmap per value**: a column with few distinct values (low cardinality), such as `product_sk`, gets one bitmap per value (bit *i* = 1 if row *i* has that value). `WHERE product_sk IN (29, 30, 74)` is an OR of three bitmaps followed by counting the 1 bits, which the CPU does with a popcount instruction, extremely fast.
- **Run-length encoding** (RLE): a sparse bitmap is compressed into "9 zeros, 1 one, the rest zeros" → many times less space.

The price: changing one row in the middle of compressed data is hard. The fix: write to memory first (like an LSM memtable), then merge to disk in batches. ClickHouse recommends **inserting in large batches** (thousands to hundreds of thousands of rows at a time), not row by row.

:::pitfall[Using ClickHouse as a transactional database]{level=senior}
Row-by-row inserts create thousands of tiny "parts", merges can't keep up, and you get *too many parts* errors. `UPDATE/DELETE` are background mutations that rewrite whole parts. Put ClickHouse behind a queue (Kafka) or a buffer to batch writes, and keep the source of truth in OLTP.
:::

## 5. Time-series and search

**Key idea:** data that is time-stamped, append-only and deleted by age (metrics, device logs) fits a time-series database; searching by text content fits a search engine.

**TimescaleDB** is a PostgreSQL extension. You create a **hypertable** and it splits itself into many child tables (**chunks**) by time range (say 1 day), and optionally by space (`device_id`). The benefits:

- Inserts always land in the newest chunk, so the index is small and fits in RAM.
- Deleting old data = dropping a chunk (instant), not `DELETE` row by row.
- Old chunks are compressed by column, and there are continuous aggregates (summary tables that update themselves).

Tips for write-heavy workloads: batch in memory, commit in batches, write in parallel with several workers, and consider `synchronous_commit = off` (the commit returns before the WAL hits disk; a crash loses at most a few hundred ms of data, but nothing gets corrupted). Use it only for data where losing a little is fine, like metrics.

**Elasticsearch** is fast thanks to an inverted index (term → list of documents), parallel execution across many shards/segments, reliance on the filesystem cache, and relevance scoring that allows early termination. Details in [Elasticsearch indexing basics](/en/posts/elasticsearch-indexing-co-ban).

:::tradeoff[TimescaleDB or InfluxDB/Prometheus]{level=mid}
- **TimescaleDB**: still PostgreSQL (SQL, joins with the device table, familiar backups); lower write throughput than a specialized system.
- **InfluxDB/Prometheus**: very good at writing and compressing metrics, its own query language, hard to join with business data.
- Infrastructure metrics → Prometheus. IoT data that must join with business data → TimescaleDB.
:::

## 6. Choosing by contention

**Key idea:** even when both cases "need strong consistency", the answer differs depending on whether requests fight over the same row. High contention is a limit of the problem, not of the database.

| Situation | Suggestion |
| --- | --- |
| Strong consistency + high concurrency + **low** contention (each user edits their own data) | NewSQL (TiDB) or a sharded RDBMS: spreading over more nodes raises TPS almost linearly. |
| Strong consistency + moderate concurrency + **high** contention (e.g. holding seats, decrementing stock) | One RDBMS node + optimistic locking / conditional updates, keep transactions short. See [optimistic and pessimistic locking](/en/posts/optimistic-va-pessimistic-locking). |
| Strong consistency + **very high** concurrency + high contention (flash sale) | Change the approach: decrement stock in Redis with Lua, queue requests, split stock into many "buckets", then write to the DB asynchronously. |

:::pitfall[Sharding to rescue one hot row]{level=senior}
Every flash-sale request updates the row `product_id = 42`. Shard by `product_id` and that row still lives on **one** shard, so TPS doesn't change. You have to reduce contention at the design level: split the stock into N sub-rows, batch requests in memory, or put Redis in front as a gate.
:::

## Remember

- State the rough ceiling of one relational node (QPS, TPS at low/high contention) and use it to estimate the number of nodes.
- Explain the four reasons an RDBMS is hard to scale out, and how LSM trees help NoSQL write fast.
- Pick a database family for: chat messages, a product catalog, revenue reports, device metrics, product search.
- Explain why columnar is fast for OLAP but slow for updates.
- Tell apart the three contention situations and the answer for each.

## Interview questions

### Mid

:::interview[When would you pick NoSQL over PostgreSQL?]{level=mid}
**When the main queries are known up front and go by key, when you need throughput or horizontal scale beyond one node, and when you don't need transactions or constraints across records.**

Example, chat messages: always read by `channel_id`, very write-heavy, no joins → Cassandra/ScyllaDB. On the other hand, orders + payments need transactions and flexible reporting → PostgreSQL, scaled with replicas/partitions first.
:::

:::interview[Why do inserts into a MySQL table with many indexes get slower as the table grows?]{level=mid}
**Each index is a B+tree; every insert has to find the right leaf page in every tree, and once the indexes outgrow RAM, each lookup is random I/O to disk.**

Random keys (UUIDv4) make it worse because they insert into the middle of the tree and cause page splits. To reduce it: fewer secondary indexes, increasing keys (UUIDv7, Snowflake), batch inserts, or an LSM-based system for write-only workloads.
:::

:::interview[Where is a columnar database faster than a row store, and where is it slower?]{level=mid}
**Faster when scanning many rows but few columns (it reads only the needed column files, compresses well, uses bitmaps); slower when reading or changing one full row, because that row is scattered across every column file.**

That's why OLTP uses a row store, reporting uses columnar, and the two are connected with CDC or Kafka.
:::

:::interview[How do ACID and BASE differ? What does eventual consistency mean in practice?]{level=mid}
**ACID promises each transaction is atomic, consistent, isolated and durable; BASE (Basically Available, Soft state, Eventually consistent) accepts that replicas disagree for a while so the system stays available and scales out.**

Eventually consistent means that if writes stop, all replicas converge on the same value, with no promise of when. In practice: you edit your profile, reload, and still see the old one; a like count jumps up and down; two people both buy the last item. The application has to cope: read from where you just wrote (read-your-writes), make operations idempotent, resolve conflicts (versions, last-write-wins) and run reconciliation jobs. Many systems let you choose consistency per request, such as Cassandra `QUORUM` or DynamoDB strongly consistent reads.
:::

:::interview[MongoDB: when do you embed a child document, and when do you reference it?]{level=mid}
**Embed when the child belongs to the parent, is always read with it and is bounded in number; reference when the child grows without limit, is shared, or is often read and updated on its own.**

- Embed: one read gets everything, and an update within one document is atomic. Examples: addresses in a user, line items in an order.
- Reference: avoids bloated documents (16 MB limit) and duplication, at the cost of a second read or a `$lookup`. Examples: comments on a post, products in an order (copy only the name and price at purchase time).
- Rule of thumb: design around your queries, not around normalisation. An array that can grow forever is a sign it should be split out.
:::

### Senior

:::interview[A system needs 3,000 write TPS with strong consistency. What do you pick?]{level=senior}
**First ask about contention: 3,000 TPS spread over millions of users is a completely different problem from 3,000 TPS on a handful of rows.**

- Low contention: one node does about 1,000 TPS, so writes must be split. Shard the RDBMS by user (Vitess/Citus) if the team is strong in MySQL/PostgreSQL, or use TiDB/CockroachDB if you need cross-shard transactions and can accept consensus latency.
- High contention: more nodes won't help; reduce contention by design (split the hot row, Redis + Lua as a gate, queueing), then write to the DB asynchronously.
:::

:::interview[Is NewSQL free? What's the price?]{level=senior}
**No. Every commit needs a majority of replicas to agree (Raft), so write latency is higher than one node: a few ms, or tens of ms across regions. Contended transactions still have to retry.**

On top of that: not full ANSI SQL, some PostgreSQL/MySQL features are missing, the cost of running many nodes, and OLAP needs a separate component. It's worth it when data and write load outgrow one node and you still need transactions.
:::

:::interview[Design storage for metrics from 1 million devices, one point every 10 seconds, kept for 90 days. Which database, and why?]{level=senior}
**A time-series database (TimescaleDB if you need to join with business data), because the data is append-only over time, read by device + time range, and deleted by age.**

Estimate: 1M / 10 s = 100K points/s, 8.64 billion points/day; at ~20 bytes/point that's ~170 GB/day, ~15 TB for 90 days uncompressed; columnar compression (usually ×10) brings it to ~1.5 TB. Hypertable with 1-day chunks, compress chunks older than 2 days, a retention policy that drops chunks after 90 days, and continuous aggregates per minute/hour for dashboards. Write through Kafka, then batch insert.
:::

:::interview[What does CAP say, and why is "MySQL is CA" the wrong way to put it?]{level=senior}
**CAP: when the network is partitioned, a distributed system must choose between answering (A) and answering with the latest value (C). P is not optional.**

A single MySQL node isn't distributed, so it isn't on the triangle at all. With async replicas, replica reads can be stale (giving up C) and failover can lose writes. PACELC adds: even in normal operation you still trade latency for consistency.
:::

:::interview[How do B-trees and LSM-trees differ? Why do write-heavy stores choose LSM?]{level=senior}
**A B-tree updates pages in place, so reads are fast but writes are random; an LSM-tree writes sequentially to memory and new files and merges later, so writes are very fast but reads and compaction cost more.**

- LSM: writes go to a WAL and a memtable, which is flushed into an immutable SSTable when full; compaction merges files in the background. A read may check several levels, and bloom filters skip files that don't hold the key.
- Write amplification (how many bytes hit the disk per byte the application writes): a B-tree rewrites a whole page for a small change; an LSM rewrites data several times across compaction rounds, but always sequentially.
- Read amplification (reads per query): low and steady for a B-tree; higher for an LSM, especially range scans. LSM also has space amplification, since old versions stay until compaction.
- So logs, metrics, messages and time series tend to use LSM (Cassandra, RocksDB, ScyllaDB); read-heavy OLTP uses B-trees (InnoDB, PostgreSQL).
:::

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

---

Notes based on the System Design course (Ronin Engineer), rewritten in my own words.
