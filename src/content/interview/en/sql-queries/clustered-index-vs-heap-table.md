---
title: "What is a clustered index, and how do InnoDB and PostgreSQL storage models affect index design?"
level: mid
access: pro
order: 340
tags: [index, innodb, postgresql, storage]
posts: [index-ben-trong-b-tree-clustered-heap]
related: [uuid-vs-auto-increment-primary-key, covering-index-and-scan-types, primary-key-vs-unique-key]
---

## Short answer

A clustered index is one whose leaves *are* the data rows, so the table is stored in key order. InnoDB always organises a table as a clustered index on the primary key (without a PK it uses the first unique NOT NULL key, or a hidden row id); you can't pick another column. PostgreSQL stores tables as an unordered heap; every index, including the PK, is secondary and points to a physical location (TID).

## Deep dive

**InnoDB:** secondary indexes store the PK value, not a row address. A secondary lookup means two tree traversals (secondary → PK → clustered). Why: when rows move due to page splits, only the clustered index changes and secondaries need no update. Design consequences:

- The PK should be **short** (every secondary index carries it) and **increasing** (append at the end, avoid page splits).
- PK range queries are very fast because adjacent rows share pages.
- Secondary indexes are automatically covering for the PK column.

**PostgreSQL:** indexes point straight at the TID, one hop to the heap. But with MVCC, an `UPDATE` writes a new row version at a new location → in principle *every* index must be updated. **HOT updates** (Heap-Only Tuple) avoid that when (1) no indexed column changes and (2) the page has free space. To raise the HOT ratio: set `fillfactor = 80–90` on update-heavy tables, and don't index frequently changing columns like `updated_at` unless needed. Watch `n_tup_hot_upd` in `pg_stat_user_tables`. The `CLUSTER` command reorders the table once and does not maintain it.

**Rebuilding indexes:** B+trees don't become unbalanced, but they can **bloat** (half-empty pages after many deletes/updates). Measure with `pgstattuple`; if bloat is high, use `REINDEX CONCURRENTLY` (PG 12+) or `OPTIMIZE TABLE` in MySQL. No need for blind periodic rebuild schedules.

## Tips & follow-ups

- Comparing both models is a senior point: InnoDB is fast for PK lookups, PostgreSQL is cheap for secondary lookups but heavier on updates.
- Follow-up: "Why is UUIDv4 a slow InnoDB PK?" → random inserts into the clustered index.
- Mentioning `fillfactor` and HOT shows PostgreSQL operations experience.
- **Common misconception:** "PostgreSQL has clustered indexes via `CLUSTER`" — that's a one-time sort; new data doesn't keep the order.
