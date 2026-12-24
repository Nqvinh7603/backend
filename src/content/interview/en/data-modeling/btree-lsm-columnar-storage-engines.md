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

A **B-tree** updates in place: fast reads, random writes. An **LSM-tree** writes sequentially and later merges files (compaction): very fast writes, costlier reads. **Columnar** stores by column: very fast analytical scans.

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

## 1. How do the three differ?

Like three ways to keep a ledger: B-tree is a book with an index where you edit the right page; LSM appends to the end and periodically recopies it tidily; columnar keeps one book per column, so summing a column is very fast.

| Criterion | B-tree | LSM | Columnar |
|---|---|---|---|
| Writes | random, in place | sequential, very fast | in batches |
| Reading one row | fast | may check several files | slow |
| Analytical scans | medium | medium | very fast, compresses well |
| Fits | OLTP | write-heavy, metrics | reporting |

## 2. Why do inserts slow down on a heavily indexed table?

Each index is a tree; each insert goes into **every tree**. Once indexes exceed RAM, each insert means random disk reads. Random keys (UUIDv4) are worse because they insert into the middle of the tree.
- Drop secondary indexes you don't need.
- Use increasing keys (UUIDv7).
- Insert in batches.

## 3. Where does LSM pay?

- Reads may have to check several files; **bloom filters** skip files that don't contain the key.
- **Compaction** takes IO and CPU and can spike latency.
- Deletes leave "tombstones" that slow reads until compacted.

## Follow-up questions

- **A common architecture?** OLTP on a B-tree, streamed to columnar via CDC/Kafka for reporting.
- **Does MySQL have an LSM?** MyRocks: still SQL, different engine.
- **Trap:** "LSM is always faster." It trades write speed for read and compaction cost.
