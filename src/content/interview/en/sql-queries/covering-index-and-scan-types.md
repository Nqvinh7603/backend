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

A **covering index** holds **every column** the query needs, so the database answers from the index **without reading the table**: PostgreSQL shows `Index Only Scan`, MySQL shows `Using index`.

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

## 1. How do the scan types differ?

Like a dictionary: if the index already gives the meaning, you don't open the page (covering); if it only gives a page number, you must turn to it (index scan).

| Scan | How | Fits when |
|---|---|---|
| `Index Scan` | walk the index, read the table once per row | few rows |
| `Index Only Scan` | read only the index | the index has every column |
| `Bitmap Scan` | collect locations, read the table in order | thousands to hundreds of thousands of rows |
| `Seq Scan` | read the whole table | most of the table |

## 2. How do you make an index cover the query?

```sql
CREATE INDEX idx_orders_cust ON orders (customer_id, created_at) INCLUDE (total);
SELECT created_at, total FROM orders WHERE customer_id = 42;  -- Index Only Scan
```

`INCLUDE` columns just ride along in the leaves and aren't used for searching. MySQL has no `INCLUDE`; add the column to the key.

## 3. Does `Index Only Scan` never read the table?

Not always. Pages not yet marked by `VACUUM` as "every row visible" still need a table read. Check `Heap Fetches` in `EXPLAIN ANALYZE`; a large number means `VACUUM` should run more often.

## Follow-up questions

- **Make every index covering?** No: bigger indexes, slower writes, more memory.
- **When does the planner pick a bitmap?** Medium row counts, or combining conditions on two indexes.
- **Trap:** "Index Only Scan means the table is never read." It depends on whether `VACUUM` has marked the pages.
