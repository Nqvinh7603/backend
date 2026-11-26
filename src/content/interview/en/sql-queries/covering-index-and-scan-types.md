---
title: "What is a covering index, and how do Index Scan, Index Only Scan and Bitmap Heap Scan differ?"
level: mid
access: free
order: 330
tags: [index, covering-index, explain]
posts: [database-phan-3, explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan]
related: [composite-index-leftmost-prefix, clustered-index-vs-heap-table, explain-vs-explain-analyze]
---

## Short answer

A covering index contains every column a query needs, so the database answers from the index without touching the table. PostgreSQL shows it as `Index Only Scan`, MySQL as `Using index` in Extra. An Index Scan reads the index and then jumps to the table per row; a Bitmap Heap Scan collects row locations from the index into a bitmap and reads the table in page order — good for a medium number of rows.

## Deep dive

| Scan type (PostgreSQL) | Mechanism | Fits when |
|---|---|---|
| `Index Scan` | Walk the index, one (random) heap read per entry | Few rows, index order needed |
| `Index Only Scan` | Read only the index, check the visibility map | Index covers all columns |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | Collect TIDs, sort by page, read the heap more sequentially | Thousands to hundreds of thousands of rows, combining indexes (BitmapAnd/Or) |
| `Seq Scan` | Read the whole table | Most of the table |

```sql
-- PostgreSQL 11+: INCLUDE adds "payload" columns to leaves, not to the key
CREATE INDEX idx_orders_cust ON orders (customer_id, created_at) INCLUDE (total);
SELECT created_at, total FROM orders WHERE customer_id = 42 ORDER BY created_at;
```

**INCLUDE vs adding to the key:** `INCLUDE` columns live only in leaves, don't affect ordering, and aren't used for searching or uniqueness — so `UNIQUE (email) INCLUDE (name)` enforces uniqueness on `email` only, and inner nodes stay small. MySQL has no `INCLUDE`; add the column to the key. InnoDB secondary indexes always contain the PK, so `SELECT id` via a secondary index is already covering.

**PostgreSQL trap:** an `Index Only Scan` still reads the heap for pages not marked all-visible in the visibility map. Check `Heap Fetches` in `EXPLAIN ANALYZE`; a large number means you need more frequent `VACUUM`.

## Tips & follow-ups

- Don't make every index covering: larger indexes, slower writes, more buffer usage.
- `SELECT *` almost always defeats a covering index — a practical reason to select only needed columns.
- Follow-up: "When does the planner pick a bitmap scan?" → medium row counts, or combining `OR` conditions across two indexes.
- **Common misconception:** "Index Only Scan guarantees no table reads" — it depends on the visibility map.
