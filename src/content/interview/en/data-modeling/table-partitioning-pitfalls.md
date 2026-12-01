---
title: "When should you partition a table, and what can break when partitioning orders by created_at?"
level: senior
access: pro
order: 620
subtopic: partition-sharding
tags: [partitioning, scaling, postgresql]
posts: [join-algorithm-va-partition, database-bai-tap-thu-vien]
related: [postgresql-index-types-gin-gist-brin, add-index-on-large-production-table, join-algorithms-nested-loop-hash-merge]
quiz:
  question: "Table `orders` is partitioned by `created_at`. A query has `WHERE customer_id = ?` with no date condition. What happens?"
  options:
    - "Partition pruning finds the partition holding that customer"
    - "Faster, because each partition is small and scans almost instantly"
    - "An error, because queries on partitioned tables must include the key"
    - "It scans every partition and can be slower than an unpartitioned table"
  answer: 3
  why: "Pruning only works when the query filters on the partition key; without `created_at` the DB checks every partition and every local index. The query still runs, just slowly."
---

## Short answer

**Partitioning** splits one logical table into several physical ones by a key; it pays off when the table is **very large**, queries **filter by the partition key**, and old data is **deleted in blocks**.

```mermaid
flowchart TD
  Q["SELECT on orders<br/>partitioned by created_at"] --> K{"WHERE has<br/>created_at?"}
  K -->|"yes"| P["Pruning: read<br/>a few partitions"]
  K -->|"no, only id"| A["Scan every partition"]
```

**3 points to say:**

1. Queries **without the partition key** scan every partition and can be slower than an unpartitioned table.
2. **Unique/PK must include the partition key**; future partitions must be **created automatically**.
3. The biggest win: **`DROP PARTITION`** instead of a mass `DELETE`.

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

## Follow-up questions

- **An "overdue loans" screen is slow on a 50-million-row table?** A partial index `WHERE returned_at IS NULL` is usually enough, no partitioning needed.
- **What interval do you partition by?** By queries and retention; monthly is common.
- **Trap:** "Partitioning makes every query faster." Queries without the partition key are usually slower.
