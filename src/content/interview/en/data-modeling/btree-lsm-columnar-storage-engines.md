---
title: "How do B-tree, LSM-tree and columnar storage differ, and when do you pick each?"
level: senior
access: pro
order: 1240
tags: [storage-engine, lsm-tree, b-tree, columnar]
posts: [chon-database-sql-nosql-newsql]
related: [sql-vs-nosql-vs-newsql-choice, atomic-counters-and-aggregated-metrics]
---

## Short answer

A B-tree (InnoDB, PostgreSQL) updates pages in place: fast key lookups, but writes are random I/O. An LSM-tree (RocksDB, Cassandra, ScyllaDB) writes sequentially to a WAL + memtable, flushes immutable files and merges them in the background (compaction): very fast writes, at the cost of more expensive reads and compaction. Columnar storage (ClickHouse, BigQuery, Parquet) stores by column: scanning many rows over few columns is extremely fast, but reading/updating a full row is slow — it is for analytics, not OLTP.

## Deep dive

### Why inserts slow down on a heavily indexed table

Each index is a B+tree; every insert must find the right leaf page in each tree. Once indexes outgrow RAM, each lookup is random I/O. Random keys (UUIDv4) make it worse by inserting into the middle of the tree, causing page splits and poor buffer pool use. Mitigations: fewer secondary indexes, increasing keys (UUIDv7, Snowflake), batched inserts, or LSM for write-mostly workloads.

### Amplification

| | B-tree | LSM |
|---|---|---|
| Write amplification | rewrites a whole page for a small change | rewrites data several times through compaction, but sequentially |
| Read amplification | low (a few pages) | may check several levels; bloom filters skip files without the key |
| Space | fragmentation | old versions/tombstones awaiting compaction |

### Columnar

Reads only the needed column files, compresses very well (same-typed values sit together), and processes vectors. A single row is spread across every column file, so point lookups and updates are expensive. A common architecture: OLTP on a row store, shipped to columnar via CDC/Kafka for reporting.

### Example: metrics from 1 million devices, one point per 10 s, kept 90 days

100K points/s, ~8.6 billion points/day, ~170 GB/day uncompressed. A time-series DB (TimescaleDB if you need joins with business data): daily hypertable chunks, compression of older chunks (often ×10), a retention policy dropping chunks after 90 days, continuous aggregates for dashboards, ingestion via Kafka with batch inserts.

## Tips & follow-ups

- Follow-up: "What problems does compaction cause?" — latency spikes, IO/CPU consumption, tombstones slowing reads.
- Senior point: choose the engine by read/write ratio, query pattern and deletion strategy (dropping partitions is far cheaper than row deletes).
- MyRocks is an LSM engine for MySQL — same SQL, different engine.
- **Common misconception:** LSM is always faster — it trades write speed for read and compaction cost.
