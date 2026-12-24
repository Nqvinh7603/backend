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

**Partitioning** splits one table into several physical tables by a key. It's worth it when the table is **very large**, queries **filter by the partition key**, and you need to **delete old data in blocks**.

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

## 1. Does partitioning make queries faster?

Like filing receipts in boxes by month: "March receipts" is quick to find, but "customer A's receipts" means opening every box.
- Queries **with** `created_at`: the DB reads only a few partitions (pruning).
- Queries with **only** `customer_id` or `id`: probe the index of **every** partition, possibly slower than a plain table.
- Lookups by `id` aren't faster: a 3-level or 4-level index tree differs very little.

## 2. What breaks when partitioning `orders` by `created_at`?

- **Primary key**: PostgreSQL requires the partition key in every unique key, so the PK becomes `(id, created_at)`; `id` is no longer guaranteed unique table-wide, and FKs to `orders` need both columns.
- **Pruning fails** when you wrap the column: `WHERE created_at::date = ?`.
- **Forgetting future partitions**: inserts fail. Pre-create them with `pg_partman` or a job.
- **Thousands of partitions**: slow query planning.

## 3. What's the biggest benefit?

**Instant deletion of old data** by dropping a whole partition (PostgreSQL: `DETACH PARTITION`, then `DROP TABLE`) instead of `DELETE`-ing tens of millions of rows, plus smaller vacuum and indexes per partition.

## Follow-up questions

- **Slow table: partition right away?** No, first tune queries and indexes, archive old data, add caching or replicas.
- **An "overdue loans" screen slow on 50 million rows?** A conditional index `WHERE returned_at IS NULL` is usually enough.
- **Trap:** "Partitioning makes every query faster." Queries without the partition key are often slower.
