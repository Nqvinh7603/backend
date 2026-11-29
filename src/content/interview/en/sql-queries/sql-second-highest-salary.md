---
title: "Write SQL for the second (or Nth) highest salary, handling ties and returning NULL if none?"
level: mid
access: free
order: 330
subtopic: window-cte-classics
tags: [sql-interview, window-function]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, sql-top-n-per-group, sql-null-pitfalls-not-in-avg]
---

## Short answer

Take the **distinct** salaries, sort descending, skip N−1 and take one: `SELECT DISTINCT salary ... ORDER BY salary DESC LIMIT 1 OFFSET N-1`. **Wrap it in a scalar subquery** so that with fewer than N values you get **NULL** instead of no rows. The more general way is **`DENSE_RANK()`**.

## 1. What are the ways to write it?

```sql
-- Option 1: DISTINCT + OFFSET, wrapped to return NULL
SELECT (SELECT DISTINCT salary FROM employee
        ORDER BY salary DESC LIMIT 1 OFFSET 1) AS second_highest;

-- Option 2: DENSE_RANK, easy to extend per department
SELECT MAX(salary) AS nth
FROM (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rk FROM employee) t
WHERE rk = 2;

-- Option 3: no window function, N = 2 only
SELECT MAX(salary) FROM employee WHERE salary < (SELECT MAX(salary) FROM employee);
```

## 2. What about ties?

Salaries `[100, 100, 90]`: the second highest is **90**.

| Function | Result for `[100, 100, 90]` |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 → rank 2 is 100 (wrong) |
| `RANK` | 1, 1, 3 → no rank 2 |
| `DENSE_RANK` | 1, 1, 2 → rank 2 is 90 (right) |

## 3. What if there's no second value?

With one employee you must return **one NULL row**:

- `MAX()` over an empty set and an **empty scalar subquery** both give NULL.
- A bare `LIMIT/OFFSET` returns **0 rows**.

## 4. What if salaries contain NULL?

PostgreSQL puts NULLs **first** with `DESC`. Add `WHERE salary IS NOT NULL` or `NULLS LAST`.

## Summary

- `DISTINCT` + `ORDER BY DESC` + `OFFSET N-1`, wrapped in a subquery for NULL.
- `DENSE_RANK` handles ties and extends to groups.
- `ROW_NUMBER` and `RANK` are wrong with ties.
- Filter NULLs or use `NULLS LAST`.
- An index on `salary` means reading only the first few entries.

## Follow-up questions

- **Second highest per department?** `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)`.
- **Can MySQL take `OFFSET N-1`?** No, `LIMIT/OFFSET` accept only constants or parameters; compute it in the app or a routine.
- **What should you ask before writing?** Whether "second" means by value or by person.
- **Trap:** "`ORDER BY salary DESC LIMIT 1 OFFSET 1` is enough." Wrong with ties and when there's no second row.
