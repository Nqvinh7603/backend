---
title: "How do you index a table: what do you base it on, which columns, and how many is enough?"
level: mid
access: pro
order: 470
subtopic: indexes
tags: [index, performance, query-tuning]
posts: [index-ben-trong-b-tree-clustered-heap, sql-chay-the-nao-va-execution-plan]
related: [composite-index-leftmost-prefix, covering-index-and-scan-types, why-index-not-used-sargable-query, add-index-on-large-production-table]
quiz:
  question: "A hot query: `WHERE tenant_id = ? AND status = ? ORDER BY created_at DESC LIMIT 20`. Which index fits best?"
  options:
    - "`(created_at, tenant_id, status)`"
    - "Three separate indexes on `tenant_id`, `status`, `created_at`"
    - "`(tenant_id, status, created_at)`"
    - "`(status, created_at, tenant_id)`"
  answer: 2
  why: "The standard order is equality columns first, sort column after: seek straight to `tenant_id` + `status`, read in `created_at` order and stop after 20 rows. Putting `created_at` first or in the middle means scanning rows of other tenants."
  wrong:
    - "With `created_at` first there is no seek by tenant: the scan walks by time through every other tenant's rows."
    - "Combining indexes (bitmap) loses the `created_at` order, so all matching rows must be fetched and sorted to get 20."
    - "Without `tenant_id` up front, it scans rows of that `status` for every tenant in time order until it finds 20."
---

## Short answer

Start from the real queries that use the most time. Give each one a multi-column index in this order: equality columns, range or sort columns, then read-only columns. Verify with `EXPLAIN ANALYZE`.

```mermaid
flowchart TD
  S["pg_stat_statements,<br/>slow query log"] --> Q["Most frequent,<br/>slowest queries"]
  Q --> C["Composite index:<br/>= → range → read cols"]
  C --> E["Confirm with<br/>EXPLAIN ANALYZE"]
  E --> G["Merge duplicates,<br/>drop unused"]
```



**3 points to say:**

1. Index real queries, with measurements.
2. Order: equality, range/sort, read-only columns.
3. Index foreign keys on child tables.

## 1. Sort `pg_stat_statements` by total time

A query that takes 3 ms but runs 2 million times a day costs 6,000 seconds. A report that takes 40 seconds and runs 10 times a day costs 400. The first one deserves an index sooner, so sort the list by total time (`total_exec_time`). On MySQL, read the slow query log.

## 2. A multi-column index for customer and status

```sql
SELECT id, total FROM orders
WHERE customer_id = ? AND status = 'PAID'
ORDER BY created_at DESC LIMIT 20;
CREATE INDEX ON orders (customer_id, status, created_at DESC) INCLUDE (id, total);
-- reads in the right order, stops after 20 rows, no sort
```

The two equality columns come first and take the database to the part of the index holding one customer's `PAID` orders. Rows there are already in `created_at` order, so it reads 20 and stops. `INCLUDE` carries the returned columns, which usually saves reading the table. There is more in [composite index and leftmost prefix](https://steelreed.com/en/interview/sql-queries/composite-index-leftmost-prefix/).

## 3. Columns that do and don't need their own index

A column with two values, such as `is_deleted`, rarely earns an index. Build a partial index on the column you filter by, with `WHERE is_deleted = false`. A column wrapped in a function, such as `LOWER(email)`, can't use a plain index, so rewrite the condition or use an expression index. If `(a, b)` exists, `(a)` is usually redundant.

Foreign keys on child tables should have one. PostgreSQL doesn't create it, and every parent delete then scans the whole child table.

## Follow-up questions

- **How many indexes are enough?** There is no fixed number. Keep few on write-heavy tables and drop those with `idx_scan = 0`, except the ones behind `PRIMARY KEY` and `UNIQUE`.
- **A query with `OR` across two columns?** Two separate indexes, or rewrite as `UNION` (`UNION ALL` returns a row twice when it matches both sides).
- **Trap:** Give every `WHERE` column its own index and each `INSERT` has to write to all of them, while reads rarely match one multi-column index built for the query.
