---
title: "How joins run (nested loop, hash join, merge join) and when to partition a table"
description: "The three join algorithms and when the database picks each one, hash joins spilling to disk, the LEFT JOIN plus WHERE trap, join decomposition, partitioning vs sharding, MySQL partitioning limits, and the escalation ladder for a table that has grown too big."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [nested-loop-join, hash-join, merge-join, table-partitioning, partition-pruning, sharding]
---

> **Query optimization** series: [1. How SQL runs and reading execution plans](/en/posts/sql-chay-the-nao-va-execution-plan) · [2. PostgreSQL index lab on an airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh) · **3. Join algorithms and partitioning**

:::summary
```mermaid
flowchart LR
  subgraph Build["1. Build: smaller input"]
    C["filtered bookings"] --> H["Hash table on book_ref"]
  end
  subgraph Probe["2. Probe: larger input"]
    T["tickets, 3.1 million rows"] --> L{"in the table?"}
  end
  H -.-> L
  L -->|"yes"| O["Emit joined row"]
```

- **Nested loop**: each outer row looks up the inner table; needs an index on the inner side, good with `LIMIT`.
- **Hash join**: build from the smaller input, probe with the larger; needs memory, spills to disk otherwise (`Batches > 1`).
- **Merge join**: walks two sorted inputs in parallel; common in PostgreSQL, absent in MySQL.
- A condition on the right-hand table placed in `WHERE` turns a `LEFT JOIN` into an `INNER JOIN`.
- **Partitioning** splits a table within one server; **sharding** splits across servers to scale writes.

**Read on if:** you see `Hash Join` or `Nested Loop` in a plan without knowing whether that's good, or someone proposes "partition the table to make it faster".
:::

::::sheet
### Three join algorithms
Databases join in three ways. None always wins; the **optimizer** picks based on estimated row counts and available indexes.

| Algorithm | Needs | Fits when |
| --- | --- | --- |
| Nested loop | Index on the inner table | Few rows, a `LIMIT` |
| Hash join | Memory (`work_mem`) | Joining most of two big tables |
| Merge join | Two sorted inputs | PostgreSQL; MySQL lacks it |

### How a hash join works
The **build** phase reads the smaller input into a hash table on the join key; the **probe** phase reads the larger input and looks each row up. O(n + m), no index needed, but short on memory it **spills to disk** (`Batches > 1`).

```mermaid
flowchart TD
  S["Smaller input"] -->|build| H["Hash table on the join key"]
  L["Larger input, row by row"] -->|probe| H
  H --> R["Matching rows"]
  H -.->|"exceeds work_mem"| D["Spills to disk: Batches > 1"]
```

### Writing joins correctly
The optimizer orders the tables itself; your job is indexing the `ON` columns and placing conditions correctly. A right-table condition in **`WHERE`** turns a `LEFT JOIN` into an `INNER JOIN`.

```sql
-- Wrong: drops users with no orders
SELECT u.id, o.id FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'PAID';
-- Right: filter in ON
LEFT JOIN orders o ON o.user_id = u.id
               AND o.status = 'PAID';
```

### Partition or shard
**Partitioning** splits a table into pieces on **one** server: less to read, cheap removal of old data. **Sharding** splits across **many** servers to scale writes.

- One month: 188 ms down to 11.6 ms through pruning
- Drop a month: `DELETE` 316 ms, `DETACH` 2 ms
- PK/unique must include the partition key
- No key filter: scans all 15 partitions

### When a table gets too big
Measure first, then **climb one step at a time**, moving up only when the current step isn't enough. Each step costs more and is harder to undo.

```mermaid
flowchart TD
  A["Rewrite the query"] --> B["Index"]
  B --> C["Archive"]
  C --> D["Cache"]
  D --> E["Read replica"]
  E --> F["Partition, shard"]
  F --> G["A different database"]
```

### Remember
- Nested loop needs an index on the inner table.
- Hash join needs no index, but needs memory.
- Partition: one server; shard: many servers.
- Climb step by step; don't jump straight to sharding.
### Interview points
- When does a hash join win? → Joining most of two big tables on equality.
- `Batches: 4` on a Hash node? → Build didn't fit `work_mem`, spilled to disk.
- Partition `orders` by date, what breaks? → Unique, FKs, queries without the key.
### Common mistakes
- Filtering the right table of a `LEFT JOIN` in `WHERE`.
- Partitioning a small table, or one queried mostly by id.
- Forgetting `work_mem` applies per node, not per query.
::::

## 1. The problem

The same `bookings JOIN tickets` over 2.1 million bookings and 3.1 million tickets: a nested loop takes **3.7 seconds**, a hash join **0.7 seconds**. The database picks how to join, and picks wrong when its row estimates are wrong.

## 2. Key idea

| Algorithm | Good when | Breaks when |
| --- | --- | --- |
| Nested loop | few outer rows, inner indexed, `LIMIT` | the outer side is bigger than estimated, the inner lacks an index |
| Hash join | joining most of two large tables on equality | memory runs short |
| Merge join (PostgreSQL) | inputs already ordered by the key, `ORDER BY` on the join key | two large inputs must be sorted first |

When a plan is bad, suspect the **row estimates** before the algorithm. MySQL has only nested loop and hash join (since 8.0.18).

PostgreSQL's `work_mem` is a limit **per Sort or Hash node** of each query: 200 connections × 3 nodes × 256 MB can exhaust the server's RAM. Raise it only for report jobs, with `SET LOCAL`.

### 2.1 When to partition?

Partitioning splits rows by a **partition key**; **pruning** is the planner skipping partitions that can't hold the wanted rows.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| RANGE partitions by time | data with a lifecycle, queries filtered by date, whole months to drop | the main queries don't filter on the key |
| Sharding | one node (even with replicas) can't take the write load | queries, indexes or archiving can still be fixed |

Counting one month on a plain table: a Seq Scan of the whole table, 188 ms; on a partitioned table: one partition scanned, 11.6 ms. Dropping a month: `DELETE` 316 ms plus WAL, `DETACH PARTITION` 2 ms. But a lookup by `book_ref` (no key) becomes **15 Index Scans**, one per partition.

## 3. In SQL

The most common `LEFT JOIN` trap, and creating a partitioned table.

```sql
-- Every customer, with their PAID order if any: condition in ON
SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID';
-- An | 10    Binh | NULL    Chi | NULL

-- Condition in WHERE: NULL = 'PAID' isn't true, customers without one drop out
SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID';
-- An | 10            (the plan shows Hash Join, no longer Hash Left Join)

CREATE TABLE bookings_p (
  book_ref char(6) NOT NULL, book_date timestamptz NOT NULL, total_amount numeric(10,2) NOT NULL,
  PRIMARY KEY (book_ref, book_date)            -- must include the partition key
) PARTITION BY RANGE (book_date);
CREATE TABLE bookings_p_201703 PARTITION OF bookings_p
  FOR VALUES FROM ('2017-03-01') TO ('2017-04-01');
```

Uniqueness is checked **within each partition**: with PK `(book_ref, book_date)`, `book_ref` is no longer guaranteed unique across the table.

::::deep[Reading the three algorithms in a plan]
```text
Nested Loop  (actual time=1.378..428.104 rows=196171 loops=1)
  ->  Seq Scan on bookings b  (rows=132789)
  ->  Index Only Scan using tickets_book_ref_idx on tickets t  (actual time=0.002..0.002 rows=1 loops=132789)
```

Each lookup is 0.002 ms; times `loops=132789` that's about 270 ms.

```text
Hash Join  (actual time=148.566..728.749 rows=196171 loops=1)
  ->  Seq Scan on tickets t  (rows=3100000)
  ->  Hash  (rows=132789)  Buckets: 262144  Batches: 1  Memory Usage: 7106kB
```

`Batches: 1` means it fit in memory. Lower `work_mem` to 1 MB and it becomes `Batches: 4` with `temp written`: it spilled to disk. A merge join appears when `ORDER BY` matches the join key and both sides have an index: no Sort, no hash table, an early stop under `LIMIT`.

When a table is too big, climb one step at a time, measuring before each: rewrite queries → indexes → archiving → caching → read replicas → partitioning or sharding → a different database. Each later step costs more and is harder to undo.
::::

## 4. Working with AI

**Hand to AI:** reading long plans and pointing at the node with the worst estimate.

**Check in AI-written code:**

- [ ] Columns in `ON` are indexed on the inner side.
- [ ] Conditions on a `LEFT JOIN`'s right-hand table sit in `ON`, unless filtering on purpose (`WHERE o.id IS NULL`).
- [ ] No server-wide `work_mem` increase; only `SET LOCAL` for the job that needs it.
- [ ] Partitioning only when main queries filter on the partition key; the key isn't wrapped in a function.

## 5. Exercises

### Exercise 1: Review an "every customer" report

The AI added a filter to the "every customer and this month's revenue" report, describing it as "just a date condition". The report drops from 12,000 customers to 3,400. Find the bug, fix it.

```sql
SELECT c.id, c.name, coalesce(sum(o.total), 0) AS revenue
FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.created_at >= date_trunc('month', now())
GROUP BY c.id, c.name;
```

::::deep[Solution to Exercise 1]
The condition on `o` is in `WHERE`: customers with no order this month have a NULL `o.created_at` and are removed. The `LEFT JOIN` becomes an `INNER JOIN`, leaving only the 3,400 customers who ordered.

Fix: move the condition into `ON`: `LEFT JOIN orders o ON o.customer_id = c.id AND o.created_at >= date_trunc('month', now())`. Check: the result's `count(*)` equals that of `customers`. Test with a customer who has no orders.
::::

### Exercise 2: Partition or not

`bookings` has 800 million rows, 600 GB. The p95 of the "passenger booking history" API went from 50 ms to 900 ms. The AI suggests partitioning by month of `book_date`. The API filters by `passenger_id`, sorts by `book_date DESC`, and paginates with `OFFSET`. Decide and explain.

::::deep[Solution to Exercise 2]
Don't partition by month yet: the main query filters on `passenger_id`, not `book_date`, so every partition would be scanned; it gets worse.

Climb the low steps first: an index on `(passenger_id, book_date DESC)`, and replace `OFFSET` with keyset pagination (`WHERE passenger_id = :id AND book_date < :last ORDER BY book_date DESC LIMIT 20`). Those two usually bring p95 back to tens of ms.

Monthly partitions can still be worth it later for cheap deletion of old data (`DETACH PARTITION`), and the index above can be created on every partition.
::::

## Summary

- Nested loops need indexes, hash joins need memory, merge joins need order.
- `work_mem` applies per node; raise it only for report jobs.
- Conditions on a `LEFT JOIN`'s right-hand table go in `ON`.
- Partitioning only helps when queries filter on the key; only sharding scales writes.

Read more: [PostgreSQL index lab on an airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh).

## Useful phrases for interviews

- "The planner chose a nested loop because it expected only a handful of outer rows."
- "A hash join doesn't need an index, but it does need enough work_mem, otherwise it spills to disk in batches."
- "MySQL doesn't have a merge join, so I wouldn't carry that intuition over from Postgres."
- "That filter belongs in the ON clause; in WHERE it silently turns the left join into an inner join."
- "I'd use EXISTS here; joining and then adding DISTINCT just to remove duplicates is wasted work."
- "Partitioning helps us read less and drop old data cheaply, but it doesn't give us more write capacity."
- "Before partitioning, I'd check that the main queries actually filter on the partition key."
- "Let's go up the ladder one step at a time: query, index, archive, cache, replicas, and only then partitioning or sharding."
