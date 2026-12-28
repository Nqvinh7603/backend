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

Comparing with NULL gives UNKNOWN, and `WHERE` keeps only TRUE. So `x NOT IN (1, 2, NULL)` is never true. `AVG`, `SUM` and `COUNT(col)` ignore NULL.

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

## 1. One NULL `customer_id` makes `NOT IN` return nothing

The list of customers who never bought anything works fine until a guest order arrives with a NULL `customer_id`. From then on it is empty, and no error is raised.

```sql
-- Empty if any order has customer_id IS NULL
SELECT * FROM customer WHERE id NOT IN (SELECT customer_id FROM orders);
-- Safe
SELECT * FROM customer c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

The database reads the first query as `id <> a AND id <> b AND id <> NULL`. The last part is UNKNOWN, so the whole condition can only be FALSE or UNKNOWN. `NOT EXISTS` only asks whether a matching row exists, and an order with a NULL `customer_id` matches nobody, so it has no effect.

## 2. `AVG` divides by the number of non-NULL rows

For three tests scored `10, NULL, 6`, `AVG(score)` returns 8, which is 16 divided by 2. If NULL means the test was skipped and should count as zero, write `AVG(COALESCE(score, 0))` to get 5.33.

NULL can also be useful: `100.0 * completed / NULLIF(total, 0)` returns NULL when `total` is 0 instead of a division-by-zero error.

## 3. Comparison syntax that accounts for NULL

| Want | Write |
|---|---|
| Is NULL | `col IS NULL` |
| Equal, treating two NULLs as equal | PostgreSQL `IS NOT DISTINCT FROM`, MySQL `<=>` |
| Not X, NULL included | `(col <> 'X' OR col IS NULL)` |

## Follow-up questions

- **What does `WHERE col = NULL` return?** Always nothing, even when the column has NULLs.
- **How do you prevent this at the source?** Make every column `NOT NULL` unless it has a reason to be empty.
- **Trap:** Swapping `NOT IN` and `NOT EXISTS` without checking for NULLs. They give the same result only when neither compared column contains NULL.
