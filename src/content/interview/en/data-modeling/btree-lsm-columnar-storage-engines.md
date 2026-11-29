---
title: "How do B-tree, LSM-tree and columnar storage differ, and when do you pick each?"
level: senior
access: pro
order: 730
subtopic: choose-database
tags: [storage-engine, lsm-tree, b-tree, columnar]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, atomic-counters-and-aggregated-metrics]
---

## Short answer

A **B-tree** (InnoDB, PostgreSQL) **updates pages in place**: fast key lookups, but writes are random I/O. An **LSM-tree** (RocksDB, Cassandra, ScyllaDB) **writes sequentially** to a WAL + memtable, flushes immutable files and merges them in the background (**compaction**): very fast writes, costlier reads and compaction. **Columnar** (ClickHouse, BigQuery, Parquet) **stores by column**: scanning many rows and few columns is extremely fast, updating a row is slow.

## 1. What is each engine type good for?

| Aspect | B-tree | LSM | Columnar |
|---|---|---|---|
| Writes | Random I/O, in place | Sequential, very fast | In batches |
| Single-row read | Fast | May check several levels | Slow (spread over every column file) |
| Analytical scans | Medium | Medium | Very fast, compresses well |
| Good for | OLTP | Write-heavy, time series | Reporting, analytics |

## 2. Why do inserts slow down on a table with many indexes?

Each index is a B+tree; each insert must find the right leaf **in every tree**. Once indexes exceed RAM, each lookup is random I/O. **Random keys** (UUIDv4) are worse: inserting mid-tree causes page splits and poor buffer-pool use.

- Drop secondary indexes you don't need.
- Use increasing keys (UUIDv7, Snowflake).
- Insert in batches, or use LSM for write-dominated workloads.

## 3. How does "amplification" differ?

| Kind | B-tree | LSM |
|---|---|---|
| Write | Rewrites a whole page for a small change | Rewrites data several times via compaction, but sequentially |
| Read | Low (a few pages) | May touch several levels; **bloom filters** skip files without the key |
| Space | Fragmentation | Old versions and tombstones awaiting compaction |

## 4. Why is columnar fast?

- **Reads only the needed column files**.
- **Compresses very well**: same-typed values sit together.
- **Vectorized execution**.

A common architecture: OLTP on a row store, streamed into columnar via **CDC/Kafka** for reporting.

## Summary

- B-tree: good reads, random writes; the OLTP default.
- LSM: fast sequential writes, paid for in reads and compaction.
- Columnar: fast analytics, not for OLTP.
- Slow inserts: fewer indexes, increasing keys, batched writes.
- Choose by read/write ratio, query patterns and how data is deleted.

## Follow-up questions

- **What problems does compaction cause?** Latency spikes, IO/CPU usage, tombstones slowing reads.
- **Is there an LSM engine for MySQL?** MyRocks: same SQL, different engine.
- **Trap:** "LSM is always faster." It trades write speed for read and compaction cost.

::::deep[Example: metrics for 1 million devices, one point every 10 seconds, kept 90 days]
100,000 points per second, about 8.6 billion points per day, about 170 GB per day uncompressed. Use a time-series DB (TimescaleDB if you need joins with business data): a hypertable chunked by day, compress old chunks (often around 10×), retention that drops chunks after 90 days, continuous aggregates for dashboards, writes via Kafka then batch inserts. Dropping a chunk/partition is far cheaper than deleting rows one by one.
::::
