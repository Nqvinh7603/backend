---
title: "What is a covering index, and how do Index Scan, Index Only Scan and Bitmap Heap Scan differ?"
level: mid
access: free
order: 440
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

1. A covering index answers **without reading the table**; **`SELECT *`** almost always breaks covering.
2. PostgreSQL adds covering columns with **`INCLUDE`**; MySQL adds them to the key.
3. **Bitmap scans** suit a medium number of rows or combined conditions; high **`Heap Fetches`** means `VACUUM` should run more often.

## 1. How do the scan types differ?

| Scan (PostgreSQL) | How it works | Good when |
|---|---|---|
| `Index Scan` | Walk the index, one heap read per entry (random) | Few rows, index order needed |
| `Index Only Scan` | Read only the index, check the visibility map | Index covers all columns |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | Collect TIDs, sort by page, read the heap more sequentially | Thousands to hundreds of thousands of rows, combining indexes |
| `Seq Scan` | Read the whole table | Most of the table |

## 2. How do you make an index cover the query?

```sql
-- PostgreSQL 11+: INCLUDE adds "carried" columns at the leaves
CREATE INDEX idx_orders_cust ON orders (customer_id, created_at) INCLUDE (total);
SELECT created_at, total FROM orders WHERE customer_id = 42 ORDER BY created_at;
-- Index Only Scan
```

## 3. How is `INCLUDE` different from adding key columns?

- **Leaves only**: not part of the sort order, not searchable, inner nodes stay smaller.
- **Not part of uniqueness**: `UNIQUE (email) INCLUDE (name)` enforces uniqueness on `email` only.
- **MySQL has no `INCLUDE`**: add the column to the key. InnoDB secondaries always contain the PK, so `SELECT id` from one is already covering.

## 4. Does `Index Only Scan` guarantee no table reads?

**No.** If a page isn't marked **all-visible** in the visibility map, the heap must still be read for the MVCC check. Look at `Heap Fetches` in `EXPLAIN ANALYZE`; a large number means you need more frequent `VACUUM`.

## Follow-up questions

- **When does the planner pick a bitmap scan?** Medium row counts, or combining `OR`/`AND` conditions on two indexes (BitmapOr/BitmapAnd).
- **Should every index be covering?** No: bigger indexes, slower writes, more buffer usage.
- **Trap:** "Index Only Scan means the table is never read." It depends on the visibility map.

::::deep[Visibility map and the cost of covering]
The visibility map marks a heap page all-visible when every row on it is visible to every transaction; `VACUUM` sets the bit and any write to the page clears it. Constantly written tables therefore benefit less from Index Only Scan. Extra index columns make leaves bigger, with fewer entries per page, so they only pay off for hot queries.
::::
