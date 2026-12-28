---
title: "When should you partition a table, and what can break when partitioning orders by created_at?"
level: senior
access: max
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
  wrong:
    - "Pruning drops partitions only by conditions on the partition key `created_at`; `customer_id` says nothing about where rows are."
    - "Each partition is small, but the DB has to probe the index of every one, which adds up to more than probing a single index."
    - "A query without the partition key still runs and returns correct results; it just gets no pruning and is slow."
---

## Short answer

Partition when the table is very large, most queries filter by the partition key, and you need to delete old data in blocks. With `orders` split by `created_at`, queries without a date check every partition, and the primary key must include `created_at`.

```mermaid
flowchart TD
  Q["SELECT on orders<br/>partitioned by created_at"] --> K{"WHERE has<br/>created_at?"}
  K -->|"yes"| P["Pruning: read<br/>a few partitions"]
  K -->|"no, only id"| A["Scan every partition"]
```

**3 points to say:**

1. No partition key: scan everything.
2. The primary key must include the partition key.
3. The big win: deleting in blocks.

## 1. Deleting old data with `DETACH PARTITION`

A `DELETE` of tens of millions of rows runs for a long time and leaves many dead rows for vacuum. With monthly partitions you run `DETACH PARTITION`, then `DROP TABLE`, and it's done almost at once. This is the best reason to partition.

## 2. Queries without the partition key probe every partition

With `created_at` in the condition, PostgreSQL skips the months that don't matter (pruning). With only `customer_id` it can't tell which month holds the orders, so it probes the index of each partition. 36 months means 36 probes, which can be slower than a plain table.

`WHERE created_at::date = ?` loses pruning too, because the column is wrapped. Compare the bare column with a time range.

## 3. The primary key must include the partition key

PostgreSQL requires every unique key to contain the partition key, so the primary key becomes `(id, created_at)`. Two rows with the same `id` and different times can now get in. Any table with a foreign key to `orders` has to carry `created_at` as well.

## 4. Creating next month's partition in advance

If nobody created the new month's partition, inserting its first order fails. Create partitions a few months ahead with `pg_partman` or a job, and add an alert. Avoid thousands of partitions, which slow down query planning.

## Follow-up questions

- **Slow table: partition right away?** Not yet. Fix queries and indexes and archive old data first.
- **An "overdue loans" screen slow on 50 million rows?** A partial index with `WHERE returned_at IS NULL` is usually enough.
- **Trap:** Partitioning to speed up lookups by `id`. A 3-level and a 4-level index tree differ very little, and without `created_at` the lookup has to probe every partition.
