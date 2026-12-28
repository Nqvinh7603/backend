---
title: "How do B-tree, LSM-tree and columnar storage differ, and when do you pick each?"
level: senior
access: pro_only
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
  wrong:
    - "In-place updates mean each write must find its page and do random I/O, which is slow under very heavy writes."
    - "Columnar suits analytical scans; a single-row insert has to touch every separately stored column, so it is slow."
    - "An LSM-tree does need compaction, and a key read may check several files, so it usually costs more than a B-tree."
---

## Short answer

A B-tree updates in place: fast reads, random writes. An LSM-tree writes sequentially and merges files later: very fast writes, costlier reads. Columnar stores data by column, so analytical scans are very fast.

```mermaid
flowchart TD
  W{"Main workload?"} -->|"mixed OLTP"| B["B-tree<br/>InnoDB, PostgreSQL"]
  W -->|"write-heavy"| L["LSM-tree<br/>RocksDB, Cassandra"]
  W -->|"scan many rows, few columns"| C["Columnar<br/>ClickHouse, Parquet"]
```

**3 points to say:**

1. B-tree is the OLTP default.
2. LSM writes fast and pays at read time.
3. Columnar is for reporting, not OLTP.

## 1. How B-tree, LSM-tree and columnar storage write data

A B-tree finds the page that holds the key and edits that page. Reading by key later follows one path from root to leaf, which makes it the default for OLTP.

An LSM-tree writes a log entry and keeps the new row in memory, then flushes a whole batch into one sorted file. The disk only sees sequential writes, which suits hundreds of thousands of metrics per second.

Columnar storage keeps each column separately. Averaging one column of a 50-column table reads just that column, but inserting a single row touches all 50. Use it for reporting and load it in batches.

## 2. Why many secondary indexes slow down inserts

With five secondary indexes, every insert goes into the table and all five index trees. Once the trees outgrow RAM, many inserts wait for a page to be read from disk. UUIDv4 keys make it worse because they land at random all over the tree. Drop unused indexes first, then move to increasing keys such as UUIDv7 and insert in batches.

## 3. Read and compaction costs of an LSM-tree

A key can live in several files, so a read has to search through them; bloom filters skip files that certainly don't contain it. Compaction merges files in the background, takes IO and CPU, and can spike latency. A delete only writes a marker (a tombstone), and until it is merged away, reads still have to step over it.

## Follow-up questions

- **A common architecture?** OLTP on a B-tree, streamed to columnar through CDC and Kafka for reporting.
- **Does MySQL have an LSM?** Yes, MyRocks.
- **Trap:** Switch to LSM because it's said to be fast, in an app that mostly reads, and you take on costlier reads and compaction without using the write speed.
