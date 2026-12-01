---
title: "What are the NULL pitfalls in SQL, and why can NOT IN return nothing?"
level: mid
access: free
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
---

## Short answer

SQL uses **three-valued logic**: comparing with NULL yields **UNKNOWN**, and `WHERE` keeps only TRUE. So `x NOT IN (1, 2, NULL)` is **never TRUE**, and `AVG`, `SUM`, `COUNT(col)` **ignore NULL**, which easily skews numbers.

```mermaid
flowchart TD
  C["x NOT IN 1, 2, NULL"] --> E["x != NULL<br/>gives UNKNOWN"]
  E --> A["TRUE AND UNKNOWN<br/>= UNKNOWN"]
  A --> W["WHERE keeps only TRUE<br/>empty result"]
```

**3 points to say:**

1. Comparing with NULL gives **UNKNOWN**; **`WHERE` keeps only TRUE**, so test for NULL with `IS NULL`.
2. Use **`NOT EXISTS`**, never `NOT IN` on a column that can be NULL.
3. **`AVG`, `SUM`, `COUNT(col)` ignore NULL**; the best defense is **`NOT NULL`** on every column with no reason to be empty.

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

## Follow-up questions

- **Does a unique index allow many NULLs?** Yes, since NULL isn't equal to NULL.
- **What does `WHERE col = NULL` return?** Always nothing.
- **Trap:** "`NOT IN` and `NOT EXISTS` are always equivalent." Only when the column has no NULLs.

::::deep[The NOT IN truth table, and why this bug slips past tests]
| Expression | Result | Kept by `WHERE`? |
|---|---|---|
| `5 NOT IN (1, 2)` | TRUE | Yes |
| `5 NOT IN (1, 2, NULL)` | UNKNOWN | No |
| `1 NOT IN (1, NULL)` | FALSE | No |
| `NULL NOT IN (1, 2)` | UNKNOWN | No |
| `NULL NOT IN (empty subquery)` | **TRUE** | Yes |

- The bug **slips past tests** because test data rarely has NULLs; one day production gets a single row with `customer_id IS NULL`, and the "customers who never ordered" report suddenly returns **0 rows** with no error.
- `NOT EXISTS` is immune because it asks "is there any matching row", which is only ever TRUE or FALSE.
- If you must keep `NOT IN`, filter NULLs inside the subquery: `NOT IN (SELECT customer_id FROM orders WHERE customer_id IS NOT NULL)`.
- Performance: declaring the column `NOT NULL` also helps the optimizer. MySQL 8 turns `NOT IN` into an antijoin only when neither side can be NULL; PostgreSQL 19 starts doing the same, earlier versions always run a `SubPlan`.
::::
