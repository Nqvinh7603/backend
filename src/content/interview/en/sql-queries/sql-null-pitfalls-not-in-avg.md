---
title: "What are the NULL pitfalls in SQL, and why can NOT IN return nothing?"
level: mid
access: free
order: 140
tags: [null, sql-basics]
posts: [database, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, exists-vs-in-vs-join-subquery, left-join-filter-on-vs-where]
---

## Short answer

SQL uses **three-valued logic**: comparing with NULL gives **UNKNOWN**, not TRUE or FALSE, and `WHERE` keeps only TRUE. So `x NOT IN (1, 2, NULL)` is **never TRUE**: a subquery returning a single NULL makes `NOT IN` return nothing. Aggregates like `AVG`, `SUM`, `COUNT(col)` **skip NULLs**, which easily skews numbers.

## 1. Why does `NOT IN` return nothing?

```sql
-- Empty if any order has customer_id IS NULL
SELECT * FROM customer WHERE id NOT IN (SELECT customer_id FROM orders);

-- Safe
SELECT * FROM customer c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

`id NOT IN (a, b, NULL)` = `id <> a AND id <> b AND id <> NULL`. The last term is UNKNOWN, so the whole expression **can never be TRUE**. `NOT EXISTS` doesn't have this problem and becomes an efficient anti-join.

## 2. How do you compare with NULL correctly?

| Want | Write |
|---|---|
| Is NULL | `col IS NULL` (not `= NULL`) |
| Compare treating NULL as a value | PostgreSQL `IS DISTINCT FROM`, MySQL `<=>` |
| Include NULLs when filtering "not X" | `col <> 'X' OR col IS NULL` |

## 3. How do aggregates go wrong?

- `AVG(score)` over `10, NULL, 6` gives **8** (divides by 2), not 5.33. If NULL means zero, use `AVG(COALESCE(score, 0))`.
- **Percentages**: `completed / total * 100` with integers gives 0 (integer division); `total = 0` raises division by zero.

```sql
ROUND(100.0 * completed / NULLIF(total, 0), 1)   -- NULL instead of an error
```

## 4. What other traps are there?

- **Sorting**: PostgreSQL puts NULLs **last** ascending, MySQL **first**; write `NULLS LAST` to be explicit.
- **Concatenation**: `NULL || 'abc'` is NULL in PostgreSQL; `CONCAT` ignores NULLs.

## Summary

- Comparing with NULL gives UNKNOWN; `WHERE` keeps only TRUE.
- Use `NOT EXISTS`, not `NOT IN`, on nullable columns.
- `AVG`, `SUM`, `COUNT(col)` skip NULLs.
- `NULLIF` avoids division by zero; `100.0` avoids integer division.
- Best defence: `NOT NULL` on every column with no reason to be empty.

## Follow-up questions

- **Does a unique index allow many NULLs?** Yes, since NULL isn't equal to NULL.
- **What does `WHERE col = NULL` return?** Always nothing.
- **Trap:** "`NOT IN` and `NOT EXISTS` are always equivalent." Only when the column has no NULLs.
