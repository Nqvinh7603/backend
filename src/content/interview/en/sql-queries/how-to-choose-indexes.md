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

Indexes follow **queries**, not tables: take the **real queries that run most**, build a **multi-column index** ordered **equality columns → range or sort columns → columns only read**, then verify with `EXPLAIN ANALYZE`.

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

## 1. Where do you get the query list?

Like adding a traffic lane: add it where traffic is heaviest all day, not by gut feeling.

- PostgreSQL: `pg_stat_statements`, sorted by **total time**.
- MySQL: the slow query log.

## 2. How do you order the columns?

```sql
SELECT id, total FROM orders
WHERE customer_id = ? AND status = 'PAID'
ORDER BY created_at DESC LIMIT 20;
CREATE INDEX ON orders (customer_id, status, created_at DESC) INCLUDE (total);
-- reads in the right order, stops after 20 rows, no sort
```

For why this order works, see [composite index and leftmost prefix](https://steelreed.com/en/interview/sql-queries/composite-index-leftmost-prefix/).

## 3. Which columns don't need their own index?

| Case | Do |
|---|---|
| Low-variety column (`is_deleted`) | partial index `WHERE is_deleted = false` |
| Column wrapped in a function in `WHERE` | rewrite the condition or use an expression index |
| `(a, b)` already exists | drop `(a)` |

## Follow-up questions

- **How many indexes are enough?** No fixed number; keep few on write-heavy tables and drop ones with `idx_scan = 0`.
- **A query with `OR` across two columns?** Two separate indexes, or rewrite as `UNION` (`UNION ALL` returns a row twice when it matches both sides).
- **Trap:** "Every column in `WHERE` gets its own index." Many single-column indexes rarely match one multi-column index built for the query.
