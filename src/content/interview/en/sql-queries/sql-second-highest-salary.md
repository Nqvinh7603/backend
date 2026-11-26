---
title: "Write SQL for the second (or Nth) highest salary, handling ties and returning NULL if none?"
level: mid
access: free
order: 170
tags: [sql-interview, window-function]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, sql-top-n-per-group, sql-null-pitfalls-not-in-avg]
---

## Short answer

Take the *distinct* salaries, sort descending, skip N−1 and take one: `SELECT DISTINCT salary ... ORDER BY salary DESC LIMIT 1 OFFSET N-1`. Wrap it in a scalar subquery so that when fewer than N values exist the result is NULL rather than empty. The more general approach is `DENSE_RANK()`.

## Deep dive

```sql
-- Option 1: DISTINCT + OFFSET, wrapped to yield NULL
SELECT (SELECT DISTINCT salary FROM employee
        ORDER BY salary DESC
        LIMIT 1 OFFSET 1) AS second_highest;

-- Option 2: DENSE_RANK, easy to extend per department
SELECT MAX(salary) AS nth
FROM (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rk
      FROM employee) t
WHERE rk = 2;

-- Option 3: no window functions
SELECT MAX(salary) FROM employee
WHERE salary < (SELECT MAX(salary) FROM employee);
```

The traps the interviewer is waiting for:

- **Ties:** salaries `[100, 100, 90]` → second highest is 90. Without `DISTINCT`, or with `ROW_NUMBER`/`RANK`, you get 100 (ROW_NUMBER) or no rank 2 at all (RANK jumps from 1 to 3).
- **Doesn't exist:** a single employee → must return one NULL row. `MAX()` over an empty set and an empty scalar subquery both give NULL; a bare `LIMIT/OFFSET` returns zero rows.
- **NULL salaries:** `ORDER BY ... DESC` in PostgreSQL puts NULLs first; add `WHERE salary IS NOT NULL` or `NULLS LAST`.
- Option 3 only works for N = 2; for general N use option 1 or 2.

Performance-wise, an index on `salary` lets options 1 and 3 read just the first few B-tree entries.

## Tips & follow-ups

- Follow-up: "Second highest salary *per department*?" → `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)`.
- Clarifying what "second" means (by value or by person) before writing scores points.
- In MySQL, `OFFSET` doesn't accept an expression like `N-1`; compute it in a function or in the application.
- **Common misconception:** `ORDER BY salary DESC LIMIT 1 OFFSET 1` is enough — wrong with ties and when there's no second row.
