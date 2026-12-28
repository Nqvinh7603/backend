---
title: "What is a covering index, and how do Index Scan, Index Only Scan and Bitmap Heap Scan differ?"
level: mid
access: pro
order: 450
subtopic: indexes
tags: [index, covering-index, explain]
posts: [database-phan-3, explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan]
related: [composite-index-leftmost-prefix, clustered-index-vs-heap-table, explain-vs-explain-analyze]
quiz:
  question: "PostgreSQL has an index `(customer_id) INCLUDE (status)` on `orders`. Which query can run as an Index Only Scan?"
  options:
    - "`SELECT status FROM orders WHERE customer_id = 7`"
    - "`SELECT * FROM orders WHERE customer_id = 7`"
    - "`SELECT total FROM orders WHERE customer_id = 7`"
    - "`SELECT status FROM orders WHERE total > 100`"
  answer: 0
  why: "An Index Only Scan needs every column the query uses in the index; here both `customer_id` and `status` are there. `SELECT *` or the `total` column forces a table read, which breaks covering."
  wrong:
    - "`SELECT *` needs every column, but the index holds only `customer_id` and `status`, so the table must be read."
    - "`total` is not in the index, so the table must be visited to fetch it."
    - "The index has no `total` to filter on, so this query cannot search with it, let alone as an Index Only Scan."
---

## Short answer

A covering index holds every column the query needs, so the database answers from the index without reading the table. PostgreSQL shows `Index Only Scan`, MySQL shows `Using index`.

```mermaid
flowchart TD
  Q["Query"] --> I["Read the index"]
  I -->|"index has all columns"| O["Index Only Scan<br/>no table read"]
  I -->|"missing columns, few rows"| S["Index Scan<br/>jump to table per row"]
  I -->|"more rows"| B["Bitmap Heap Scan<br/>read table by page"]
```

**3 points to say:**

1. All columns present: no table read.
2. `SELECT *` almost always breaks covering.
3. PostgreSQL adds covering columns with `INCLUDE`.

## 1. Adding `total` to `INCLUDE` to get an Index Only Scan

Customer 42 has 300 orders. If the index is only `(customer_id, created_at)`, the query below finds 300 entries and then still visits the table to fetch `total` for each order. Put `total` in the index and that step goes away:

```sql
CREATE INDEX idx_orders_cust ON orders (customer_id, created_at) INCLUDE (total);
SELECT created_at, total FROM orders WHERE customer_id = 42;  -- Index Only Scan
```

`INCLUDE` columns are stored alongside the key in the leaves and aren't used for searching. If the query asks for one column outside the index, or uses `SELECT *`, it is back to reading the table. MySQL has no `INCLUDE`, so there you add the column to the index key.

## 2. Four scan types in PostgreSQL's `EXPLAIN`

| Scan | How | Fits when |
|---|---|---|
| `Index Scan` | walk the index, visit the table row by row | few rows |
| `Index Only Scan` | read the index, visit the table only to check a row | the index has every column |
| `Bitmap Heap Scan` | collect locations, read the table in page order | a medium number of rows |
| `Seq Scan` | read the whole table | most of the table |

A bitmap helps when rows are scattered: if several of them share a page, that page is read only once.

## 3. High `Heap Fetches` because the table needs `VACUUM`

The index doesn't record which rows are visible. PostgreSQL checks the visibility map, and any page `VACUUM` hasn't marked as all-visible still means opening the table to check. `EXPLAIN ANALYZE` counts these visits as `Heap Fetches`. If the number is large, have `VACUUM` run more often.

## Follow-up questions

- **Should every index be covering?** No. The index gets bigger, writes get slower and it uses more memory.
- **When else does the planner use a bitmap?** To combine conditions that sit on two different indexes.
- **Trap:** A plan that says `Index Only Scan` can still read the table many times if it was just updated heavily. Check `Heap Fetches` too.
