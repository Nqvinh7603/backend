---
title: "When should you partition a table, and what can break when partitioning orders by created_at?"
level: senior
access: pro
order: 620
subtopic: partition-sharding
tags: [partitioning, scaling, postgresql]
posts: [join-algorithm-va-partition, database-bai-tap-thu-vien]
related: [postgresql-index-types-gin-gist-brin, add-index-on-large-production-table, join-algorithms-nested-loop-hash-merge]
---

## Short answer

**Partitioning** splits one logical table into several physical ones by a key (range, list, hash). It pays off when the table is **very large** (hundreds of GB, hundreds of millions of rows), **most queries filter on the partition key**, and you need to **delete/archive old data in blocks**. Main risks: queries **without the partition key scan every partition**, **unique/PK constraints must include the partition key**, and creating new partitions must be **automated**.

## 1. Should you partition a large, slow table?

Ask these first, in order:

1. Are the queries/indexes optimized?
2. Can old data be archived?
3. Would read replicas or a cache help?

Partitioning **doesn't make lookups by id faster**: a 3-level and a 4-level B-tree differ very little.

## 2. When shouldn't you partition?

- **Small tables**: extra planning overhead, many files.
- **Tables queried mostly by `id`**: `WHERE id = ?` without `created_at` probes the index of **every** partition.

## 3. What breaks when you partition `orders` by `created_at`?

| Problem | Detail |
|---|---|
| PK/unique | PostgreSQL requires the partition key in every unique constraint: the PK becomes `(id, created_at)`, so `id` is no longer guaranteed globally unique |
| FKs to `orders` | Need both columns; Hibernate must map a composite id or drop the FK |
| Pruning fails | `WHERE created_at::date = ?`, mismatched parameter types, `now()` in a prepared statement (PG 11+ has runtime pruning, but not for every case) |
| Forgotten future partitions | Inserts fail, or land in a bloating default partition |
| Updates that change the key | Rows move between partitions (delete + insert) |
| Thousands of partitions | Slow planning, many locks |

Pre-create partitions with **`pg_partman`** or a job running months ahead.

## 4. What's the biggest win?

- **Instant removal of old data** with `DETACH/DROP PARTITION` instead of `DELETE` on tens of millions of rows.
- **Smaller vacuums and indexes** per partition.

## Summary

- Partition when the table is huge, queries filter on the key, and you delete in blocks.
- Queries without the partition key get slower.
- Unique/PK must include the partition key.
- Automate creation of future partitions.
- The main win: dropping partitions instead of deleting rows.

## Follow-up questions

- **An "overdue loans" screen is slow on a 50-million-row table?** A partial index `WHERE returned_at IS NULL` is usually enough, no partitioning needed.
- **What interval do you partition by?** By queries and retention; monthly is common.
- **Trap:** "Partitioning makes every query faster." Queries without the partition key are usually slower.
