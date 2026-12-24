---
title: "What are the NULL pitfalls in SQL, and why can NOT IN return nothing?"
level: mid
access: pro
order: 260
subtopic: joins-subqueries
tags: [null, sql-basics]
posts: [database, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, exists-vs-in-vs-join-subquery, left-join-filter-on-vs-where]
quiz:
  question: "What does `SELECT * FROM t WHERE x NOT IN (1, 2, NULL)` return?"
  options:
    - "No rows, because `x <> NULL` is always UNKNOWN"
    - "Every row where `x` is neither 1 nor 2"
    - "Every row where `x` is neither 1 nor 2 and not NULL"
    - "An error, because an `IN` list cannot contain NULL"
  answer: 0
  why: "`NOT IN` means `x <> 1 AND x <> 2 AND x <> NULL`; the last part is UNKNOWN, so the whole expression is never TRUE, and `WHERE` keeps only TRUE. Use `NOT EXISTS` to avoid this trap."
  wrong:
    - "That is the result when the list has no NULL. With NULL, `x <> NULL` is UNKNOWN and no row reaches TRUE."
    - "A row with `x = 3` is dropped too: `3 <> NULL` is UNKNOWN, so the whole condition never becomes TRUE."
    - "NULL in an `IN` list is valid. The query runs quietly and returns nothing, which is what makes it a trap."
---

## Short answer

Comparing with NULL gives **unknown** (UNKNOWN), and `WHERE` keeps only TRUE rows. So `x NOT IN (1, 2, NULL)` is **never true**, while `AVG`, `SUM` and `COUNT(col)` **ignore NULL**.

```mermaid
flowchart TD
  C["x NOT IN 1, 2, NULL"] --> E["x != NULL<br/>gives UNKNOWN"]
  E --> A["TRUE AND UNKNOWN<br/>= UNKNOWN"]
  A --> W["WHERE keeps only TRUE<br/>empty result"]
```



**3 points to say:**

1. Comparing with NULL gives UNKNOWN; use `IS NULL`.
2. Use `NOT EXISTS` instead of `NOT IN`.
3. Aggregates ignore NULL.

## 1. Why does `NOT IN` return nothing?

Like asking "are you different from that stranger?" when nobody knows who the stranger is: the answer is "unknown", not "yes".

```sql
-- Empty if any order has customer_id IS NULL
SELECT * FROM customer WHERE id NOT IN (SELECT customer_id FROM orders);
-- Safe
SELECT * FROM customer c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

`id NOT IN (a, b, NULL)` means `id <> a AND id <> b AND id <> NULL`; the last part is unknown, so the whole thing **can never be TRUE**.

## 2. How do aggregates go wrong?

- `AVG(score)` over `10, NULL, 6` gives **8** (divides by 2), not 5.33. If NULL means zero points, use `AVG(COALESCE(score, 0))`.
- Division by zero: write `100.0 * completed / NULLIF(total, 0)` to get NULL instead of an error.

## 3. Comparing with NULL correctly?

| Want | Write |
|---|---|
| Is NULL | `col IS NULL` (not `= NULL`) |
| Treat NULL as a value | PostgreSQL `IS DISTINCT FROM`, MySQL `<=>` |
| Include NULL when filtering "not X" | `col <> 'X' OR col IS NULL` |

## Follow-up questions

- **What does `WHERE col = NULL` return?** Always nothing.
- **How do you prevent it at the source?** Make every column `NOT NULL` unless it has a reason to be empty.
- **Trap:** "`NOT IN` and `NOT EXISTS` are always equivalent." Only when the column has no NULLs.
