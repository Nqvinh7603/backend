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

SQL uses three-valued logic: comparing with NULL yields UNKNOWN, not TRUE/FALSE, and `WHERE` keeps only TRUE. So `x NOT IN (1, 2, NULL)` can never be TRUE, and if the subquery returns even one NULL, `NOT IN` returns an empty result. Aggregates like `AVG`, `SUM`, `COUNT(col)` skip NULLs, which quietly skews numbers.

## Deep dive

```sql
-- Empty if any order has customer_id IS NULL
SELECT * FROM customer WHERE id NOT IN (SELECT customer_id FROM orders);

-- Safe
SELECT * FROM customer c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

`id NOT IN (a, b, NULL)` = `id <> a AND id <> b AND id <> NULL` → the last term is UNKNOWN → the whole expression can never be TRUE. `NOT EXISTS` doesn't have this problem and the optimizer turns it into an efficient anti-join.

**Other traps:**

- `WHERE col = NULL` is always empty; use `IS NULL`. PostgreSQL has `IS DISTINCT FROM` for NULL-safe comparison, MySQL has `<=>`.
- `AVG(score)` over `10, NULL, 6` gives 8 (divides by 2), not 5.33. If NULL means zero, use `AVG(COALESCE(score, 0))`.
- **Percentages:** `completed / total * 100` with two integers returns 0 due to integer division; `total = 0` throws division by zero. Write `ROUND(100.0 * completed / NULLIF(total, 0), 1)` plus `COALESCE` where needed.
- `col <> 'X'` does not return rows where `col IS NULL`.
- `ORDER BY` ascending puts NULLs last in PostgreSQL but first in MySQL; say `NULLS LAST` explicitly.
- `NULL || 'abc'` is NULL in PostgreSQL; `CONCAT` ignores NULLs.

Best prevention: declare `NOT NULL` on every column that has no valid reason to be empty.

## Tips & follow-ups

- Follow-up: "Unique index with many NULLs?" → allowed, because NULL is not equal to NULL.
- Mentioning `NULLIF` to avoid division by zero is a practical touch.
- Explaining via three-valued logic rather than "it's just weird" scores points.
- **Common misconception:** `NOT IN` and `NOT EXISTS` are always equivalent — only when the column has no NULLs.
