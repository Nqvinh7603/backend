---
title: "How joins run (nested loop, hash join, merge join) and when to partition a table"
description: "The same JOIN over a few million rows takes 3.7 seconds one way and 0.7 the other. Read the plan to see how the database is joining, avoid the LEFT JOIN trap, and know when splitting a table by month really pays."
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
A nested loop looks up one row at a time, so it suits few rows and an indexed inner table. A hash join builds a hash table from the smaller side, so it suits joining most of two tables, as long as there is enough memory. Partitioning speeds up a query only if the query filters on the column used to split the table, and it doesn't let the database take more writes.
:::

::::sheet
### Comparing nested loop, hash join and merge join
No join method is always the fastest. The **optimizer** picks one from its estimated row counts and the available indexes.

| Algorithm | Needs | Fits when |
| --- | --- | --- |
| Nested loop | Index on the inner table | Few rows, a `LIMIT` |
| Hash join | Memory (`work_mem`) | Joining most of two big tables |
| Merge join | Both sides sorted by the join column | Indexes on both sides (not in MySQL) |

### A hash join builds a hash table, then looks up each row
A hash join reads the smaller table into a hash table (build), then reads the larger one and looks up each row (probe). It needs no index, but without enough memory it spills to disk.

```mermaid
flowchart TD
  S["Smaller input"] -->|build| H["Hash table on the join key"]
  L["Larger input, row by row"] -->|probe| H
  H --> R["Matching rows"]
  H -.->|"exceeds work_mem"| D["Spills to disk: Batches > 1"]
```

### A WHERE condition makes a LEFT JOIN lose rows
When `WHERE` compares a column of the right table, unmatched rows hold NULL and are removed. Put that condition in `ON`.

```sql
-- Wrong: drops users with no orders
SELECT u.id, o.id FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'PAID';
-- Right: filter in ON
LEFT JOIN orders o ON o.user_id = u.id
               AND o.status = 'PAID';
```

### The difference between partitioning and sharding
**Partitioning** splits a table into smaller ones on one server, to read less and remove old data quickly. **Sharding** spreads data over several servers to take more writes.

- Counting one month drops from 188 ms to 11.6 ms through **partition pruning**
- Removing a month: `DELETE` takes 316 ms, `DETACH` 2 ms
- Primary and unique keys must include the partition key
- A query without that key searches all 15 partitions

### What to try, in order, when a table gets too big
Measure first, then take one step at a time, moving on only when it isn't enough. Each step costs more and is harder to undo.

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
- A nested loop needs an index on the inner table.
- A hash join needs no index but does need enough memory.
- Partitions live on one server; shards are spread over several.
- Try indexes, archiving and caching before sharding.
### Interview points
- When is a hash join faster? → When joining most of two big tables on equality.
- What does `Batches: 4` on a Hash node mean? → The hash table didn't fit in memory and spilled to disk.
- What do you lose by partitioning `orders` by date? → Unique keys must include the date, and queries without it slow down.
### Common mistakes
- Filtering the right table of a `LEFT JOIN` in `WHERE`.
- Partitioning a small table, or one queried mostly by id.
- Forgetting that `work_mem` applies to each Sort or Hash node.
::::

Join 2.1 million bookings with 3.1 million tickets on PostgreSQL. Left alone, the database picks a hash join and finishes in 0.7 seconds. Forced into a nested loop, it takes 3.7. Filter down to about 6% of the bookings first and both take around 0.4 seconds. The database chooses by how many rows it expects, and when that guess is wrong, a working page suddenly hangs.

## Nested loop joins suit few rows and an indexed inner table

**A nested loop takes each outer row and looks it up in the inner table, so it suits few rows and an indexed inner join column.**

This is the plan of the filtered query:

```text
Nested Loop  (actual time=1.378..428.104 rows=196171 loops=1)
  ->  Seq Scan on bookings b  (rows=132789)
  ->  Index Only Scan using tickets_book_ref_idx on tickets t  (actual time=0.002..0.002 rows=1 loops=132789)
```

`actual time` on the inner node is for one loop, so multiply it by `loops`: 0.002 ms times 132,789 is about 270 ms.

| Situation | Result |
| --- | --- |
| A screen that needs a few dozen rows, especially with `LIMIT` | A very good fit |
| No index on the inner table | One full scan of the inner table per outer row |
| The planner expects 10 rows and gets 100,000 | Slow. When the two `rows` numbers are far apart, run `ANALYZE` first to refresh the statistics |

## Hash joins need enough work_mem to avoid spilling to disk

**A hash join builds a hash table from the smaller side, then scans the larger side once. It needs no index, only enough memory.**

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

```text
Hash Join  (actual time=148.566..728.749 rows=196171 loops=1)
  ->  Seq Scan on tickets t  (rows=3100000)
  ->  Hash  (rows=132789)  Buckets: 262144  Batches: 1  Memory Usage: 7106kB
```

| `work_mem` | In the plan | Meaning |
| --- | --- | --- |
| Enough | `Batches: 1` | The hash table fits in memory |
| Lowered to 1 MB | `Batches: 4` with `temp written` | It is split up and spilled to disk |

Don't raise `work_mem` for the whole server, because it applies to each Sort or Hash node: 200 connections, three nodes per query and 256 MB per node is more than any server can take. Use `SET LOCAL work_mem` in the reporting job's own transaction.

PostgreSQL also has the merge join, for two sides already sorted by the join column. MySQL doesn't have it, but has had hash joins since 8.0.18.

## A WHERE condition makes a LEFT JOIN lose rows

**Put conditions on the right-hand table of a LEFT JOIN in `ON`. In `WHERE`, they drop customers who have no orders.**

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
```

`WHERE` runs after the join. A customer without orders has a NULL `o.status`, which can't pass the comparison.

## When partitioning a table by month pays off

**Partition only when your main queries all filter on the partition column, or when you delete old data regularly.**

Partitioning splits one table into several child tables on the same server, by the value of a column:

```sql
CREATE TABLE bookings_p (
  book_ref char(6) NOT NULL, book_date timestamptz NOT NULL, total_amount numeric(10,2) NOT NULL,
  PRIMARY KEY (book_ref, book_date)            -- must include the partition key
) PARTITION BY RANGE (book_date);
CREATE TABLE bookings_p_201703 PARTITION OF bookings_p
  FOR VALUES FROM ('2017-03-01') TO ('2017-04-01');
```

| Task | Before | After splitting by month |
| --- | --- | --- |
| Counting one month's bookings | 188 ms | 11.6 ms, because other months are skipped |
| Removing an old month | `DELETE` 316 ms, leaves dead rows for `VACUUM` | `DETACH PARTITION` 2 ms |
| Looking up by `book_ref` | Searches one table | Searches all 15 child tables |
| Primary key | `book_ref` | Must include `book_date`, so `book_ref` is no longer guaranteed unique |

When one server can't keep up with writes, partitioning doesn't help and you have to split across servers (sharding). Try indexes, cleaning old data and caching first, because sharding is hard to undo.

## Exercises

### Exercise 1: Fix a LEFT JOIN report that loses 8,600 customers

The report "every customer and this month's revenue" returns 12,000 rows. An AI makes a small change, described as "just a date condition", and the report drops to 3,400 rows. How do you fix it, and what check do you add so this doesn't slip through again?

```sql
SELECT c.id, c.name, coalesce(sum(o.total), 0) AS revenue
FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.created_at >= date_trunc('month', now())
GROUP BY c.id, c.name;
```

::::deep[Solution to Exercise 1]
Customers who bought nothing this month are removed by the `WHERE`, leaving the 3,400 who ordered. The `coalesce` above no longer has anything to do, which is also a hint you can spot in review.

Move the condition into `ON`: `LEFT JOIN orders o ON o.customer_id = c.id AND o.created_at >= date_trunc('month', now())`.

The check: the report must have as many rows as `count(*)` on `customers`. In the test, create one customer with no orders and one whose only order is from last month, and expect revenue 0 for both.
::::

### Exercise 2: Index or partition for an 800-million-row table

`bookings` has 800 million rows, 600 GB. The p95 of the "passenger booking history" API has gone from 50 ms to 900 ms. It filters by `passenger_id`, sorts by `book_date DESC` and paginates with `OFFSET`. An AI suggests partitioning by month of `book_date`. Do you agree?

::::deep[Solution to Exercise 2]
Not yet. The API filters by `passenger_id` without naming a month, so every call would have to search every partition, possibly slower than today.

Create an index on `(passenger_id, book_date DESC)` first, then replace `OFFSET` with keyset pagination: `WHERE passenger_id = :id AND book_date < :last ORDER BY book_date DESC LIMIT 20`. Add `book_ref` as a tie-breaker if a passenger can have two bookings at the same moment. Measure p95 again; this is usually enough.

I would change my mind if the company had to keep only a few years of data. Then monthly partitions are worth it because dropping old data is so cheap, and the index above goes on each partition.
::::

## Useful phrases for interviews

- "The planner chose a nested loop because it expected only a handful of outer rows."
- "A hash join doesn't need an index, but it does need enough work_mem, otherwise it spills to disk in batches."
- "MySQL doesn't have a merge join, so I wouldn't carry that intuition over from Postgres."
- "That filter belongs in the ON clause; in WHERE it silently turns the left join into an inner join."
- "I'd use EXISTS here; joining and then adding DISTINCT just to remove duplicates is wasted work."
- "Partitioning helps us read less and drop old data cheaply, but it doesn't give us more write capacity."
- "Before partitioning, I'd check that the main queries actually filter on the partition key."
- "Let's go up the ladder one step at a time: query, index, archive, cache, replicas, and only then partitioning or sharding."
