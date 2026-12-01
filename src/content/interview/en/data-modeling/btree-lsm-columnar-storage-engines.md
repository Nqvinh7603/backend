---
title: "How do B-tree, LSM-tree and columnar storage differ, and when do you pick each?"
level: senior
access: pro
order: 730
subtopic: choose-database
tags: [storage-engine, lsm-tree, b-tree, columnar]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, atomic-counters-and-aggregated-metrics]
quiz:
  question: "A system writes hundreds of thousands of metric rows per second, reads little and mostly by key. Which storage engine fits best?"
  options:
    - "B-tree, because in-place updates make random writes the fastest"
    - "LSM-tree: very fast sequential writes, paid for with costlier reads and compaction"
    - "Columnar, because column storage makes single-row inserts fastest"
    - "LSM-tree, and it reads by key faster than a B-tree because it needs no compaction"
  answer: 1
  why: "LSM buffers writes in memory and flushes them sequentially, ideal for heavy writes; the cost is reads checking several files plus compaction. B-trees do random I/O on writes, columnar is slow at row updates."
---

## Short answer

**B-tree** updates in place (fast reads, random writes), **LSM-tree** writes sequentially then runs **compaction** (very fast writes, costlier reads), **columnar** stores by column (blazing analytical scans, slow single-row updates).

```mermaid
flowchart TD
  W{"Main workload?"} -->|"mixed OLTP"| B["B-tree<br/>InnoDB, PostgreSQL"]
  W -->|"write-heavy"| L["LSM-tree<br/>RocksDB, Cassandra"]
  W -->|"scan many rows, few columns"| C["Columnar<br/>ClickHouse, Parquet"]
```

**3 points to say:**

1. **B-tree**: good key reads, random-I/O writes; the default for **OLTP**.
2. **LSM**: fast sequential writes, paid for with **reads and compaction**; **columnar** is for analytics, not OLTP.
3. Inserts slowing down: **fewer indexes**, increasing keys, batched writes; pick the engine by **read/write ratio** and query patterns.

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

## Follow-up questions

- **What problems does compaction cause?** Latency spikes, IO/CPU usage, tombstones slowing reads.
- **Is there an LSM engine for MySQL?** MyRocks: same SQL, different engine.
- **Trap:** "LSM is always faster." It trades write speed for read and compaction cost.

::::deep[Example: metrics for 1 million devices, one point every 10 seconds, kept 90 days]
100,000 points per second, about 8.6 billion points per day, about 170 GB per day uncompressed. Use a time-series DB (TimescaleDB if you need joins with business data): a hypertable chunked by day, compress old chunks (often around 10×), retention that drops chunks after 90 days, continuous aggregates for dashboards, writes via Kafka then batch inserts. Dropping a chunk/partition is far cheaper than deleting rows one by one.
::::
