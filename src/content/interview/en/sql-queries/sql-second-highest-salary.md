---
title: "Write SQL for the second (or Nth) highest salary, handling ties and returning NULL if none?"
level: mid
access: pro
order: 330
subtopic: window-cte-classics
tags: [sql-interview, window-function]
posts: [bai-tap-sql-join-group-by]
related: [window-function-vs-group-by, sql-top-n-per-group, sql-null-pitfalls-not-in-avg]
quiz:
  question: "Salaries: 100, 100, 90. What does `SELECT salary FROM emp ORDER BY salary DESC LIMIT 1 OFFSET 1` (no `DISTINCT`) return?"
  options:
    - "90, because OFFSET skips duplicate values on its own"
    - "NULL, because there are not two distinct salaries"
    - "100, because the second row is still the duplicate 100"
    - "An error, because OFFSET requires `DISTINCT`"
  answer: 2
  why: "Without `DISTINCT`, OFFSET 1 only skips the first row, and the second row is still 100. You need `DISTINCT salary` (or `DENSE_RANK`) to get the second-highest salary, 90."
  wrong:
    - "OFFSET skips rows, not values. After skipping the first row (100), the next row is still 100."
    - "There are three rows, so a second row always exists. And there are two distinct salaries here anyway, 100 and 90."
    - "OFFSET does not require `DISTINCT`. The query is valid; it just returns something other than intended."
---

## Short answer

Take the **distinct** salary values (`DISTINCT`), sort descending, skip the first and take one; **wrap it in a subquery** so a missing value gives **NULL**. The more general way is **`DENSE_RANK()`**.

```mermaid
flowchart TD
  S["Salaries: 100, 100, 90"] --> D["DISTINCT: 100, 90"]
  D --> O["ORDER BY DESC<br/>OFFSET 1 LIMIT 1"]
  O -->|"level exists"| R["Result: 90"]
  O -->|"not enough levels"| N["Scalar subquery<br/>returns NULL"]
```


**3 points to say:**

1. `DISTINCT` + `OFFSET`, wrapped in a subquery.
2. `DENSE_RANK` handles ties.
3. No second value returns NULL.

## 1. What are the ways to write it?

Like contest prizes: two people tied at 100 points share first place, and the person with 90 is second, not third.

```sql
-- Way 1: DISTINCT + OFFSET, wrapped to give NULL
SELECT (SELECT DISTINCT salary FROM employee
        ORDER BY salary DESC LIMIT 1 OFFSET 1) AS second_highest;
-- Way 2: DENSE_RANK, easy to extend
SELECT MAX(salary) FROM
  (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rk FROM employee) t
WHERE rk = 2;
```

## 2. What about ties?

Salaries `[100, 100, 90]`: the second highest is **90**.

| Function | Result |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 → rank 2 is 100 (wrong) |
| `RANK` | 1, 1, 3 → no rank 2 |
| `DENSE_RANK` | 1, 1, 2 → rank 2 is 90 (right) |

## 3. What if there's no second value?

Return **one NULL row**. An empty scalar subquery and `MAX()` over nothing both give NULL; a bare `LIMIT/OFFSET` gives 0 rows.

## Follow-up questions

- **Second highest per department?** `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)`.
- **Salaries with NULL?** PostgreSQL sorts NULL first with `DESC`; add `WHERE salary IS NOT NULL`.
- **Trap:** "`ORDER BY salary DESC LIMIT 1 OFFSET 1` is enough." Without `DISTINCT`, `[100, 100, 90]` gives 100.
