---
title: "How do you index a table: what do you base it on, which columns, and how many is enough?"
level: mid
access: pro
order: 460
subtopic: indexes
tags: [index, performance, query-tuning]
posts: [index-ben-trong-b-tree-clustered-heap, sql-chay-the-nao-va-execution-plan]
related: [composite-index-leftmost-prefix, covering-index-and-scan-types, why-index-not-used-sargable-query, add-index-on-large-production-table]
---

## Short answer

Indexes follow **queries**, not tables: take the list of **real queries that run most often and cost the most** (`pg_stat_statements`, the slow query log), and for each one design **one composite index** ordered as **equality columns (`=`) → range or sort column → read-only columns** (if you want it covering). Confirm with `EXPLAIN ANALYZE`. Every index **slows down every write** and costs RAM, so merge indexes sharing a prefix and drop the ones nobody uses.

## 1. Where does the list of queries come from?

- **PostgreSQL**: `pg_stat_statements`, sorted by `total_exec_time` (total time, not just the slowest single run).
- **MySQL**: the slow query log, or `performance_schema.events_statements_summary_by_digest`.
- Prioritise **frequency × cost per run**, plus queries on the path of important APIs.

## 2. How do you order the columns of a composite index?

```sql
-- Query: a customer's orders by status, newest first
SELECT id, total FROM orders
WHERE customer_id = ? AND status = 'PAID'
ORDER BY created_at DESC LIMIT 20;

CREATE INDEX idx_orders_cust_status_created
  ON orders (customer_id, status, created_at DESC) INCLUDE (total);  -- INCLUDE: PostgreSQL 11+
-- Plan: Index Only Scan, stops after 20 rows, no Sort
```

- **Equality** columns first, because after a **range** column (`>`, `BETWEEN`, `LIKE 'a%'`) the following columns can no longer be used to seek.
- Putting the `ORDER BY` column right after the equality columns removes the sort step and lets `LIMIT` stop early.
- "Most selective column first" is only a secondary tip; matching the query's shape matters more.

## 3. Which columns should not (or need not) be indexed?

| Case | Why |
|---|---|
| A low-cardinality column (`is_deleted`, `gender`) on its own | The planner still picks a Seq Scan; use a **partial index** `WHERE is_deleted = false` |
| A small table of a few thousand rows | Scanning it is cheaper |
| A column wrapped in a function in `WHERE` | The index usually can't be used; rewrite the condition or use an **expression index** |
| Index `(a)` when `(a, b)` exists | Duplicate prefix, extra write cost |

## 4. How many indexes are enough?

- There is no fixed number; write-heavy tables (logs, events) should keep **few indexes**, read-heavy ones can take more.
- **Foreign keys** should be indexed on the child table: without it, `DELETE` on the parent and joins scan the whole child table (PostgreSQL does not create it for you).
- Periodically look for unused indexes: `pg_stat_user_indexes.idx_scan = 0` (watch a full business cycle, replicas included).

## Summary

- Index for real queries, measured with `pg_stat_statements`/the slow log.
- Order: equality → range/sort → extra read columns.
- Check with `EXPLAIN ANALYZE`, don't guess.
- Every index costs writes and RAM: merge duplicates, drop unused ones.
- Index foreign keys on the child table.

## Follow-up questions

- **Adding an index to a large live table?** `CREATE INDEX CONCURRENTLY` (PostgreSQL) or online DDL (MySQL); see the separate question.
- **A query with `OR` across two columns?** Two separate indexes so the planner can use BitmapOr, or rewrite as `UNION ALL`.
- **Trap:** "Every column in `WHERE` gets its own index." Several single-column indexes rarely match one composite index shaped for the query.

::::deep[The write cost of indexes and how to measure before adding one]
Every `INSERT` must add an entry to **every** index on the table; so does an `UPDATE` that changes an indexed column. In PostgreSQL, an `UPDATE` only gets the **HOT** optimisation (no index touch) when no indexed column changes and the page has room; indexing a frequently updated column loses HOT, and both table and indexes bloat faster.

A safe way to try:

1. Build a copy with realistic data volume (or staging with anonymised production data).
2. Run `EXPLAIN (ANALYZE, BUFFERS)` before and after creating the index and compare buffers read.
3. Measure write throughput with simulated load (pgbench with a custom script).
4. On PostgreSQL you can try a "hypothetical index" with the **HypoPG** extension before creating a real one.

MySQL InnoDB: every secondary index stores the **primary key** in its leaves, so a long primary key (a UUID string) makes every index bigger; use a short key or a binary, time-ordered UUID (UUIDv7).
::::
