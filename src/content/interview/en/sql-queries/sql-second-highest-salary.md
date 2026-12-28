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

Take the distinct salaries with `DISTINCT`, sort descending, skip the first and take one. Wrap it in a subquery so a missing value gives NULL. The more general way is `DENSE_RANK()`.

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

## 1. Get the second salary with `OFFSET` or `DENSE_RANK`

Three employees earn 100, 100 and 90. The question asks for the second-highest salary, so the answer is 90, even though the second row is still 100.

```sql
-- Way 1: DISTINCT + OFFSET, wrapped to give NULL
SELECT (SELECT DISTINCT salary FROM employee
        ORDER BY salary DESC LIMIT 1 OFFSET 1) AS second_highest;
-- Way 2: DENSE_RANK, easy to extend
SELECT MAX(salary) FROM
  (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rk FROM employee) t
WHERE rk = 2;
```

Way 1 is short and enough for this exact question. Interviewers often go on to ask for it per department, or for who earns that salary, and way 2 is easier to adapt. For the Nth salary, use `OFFSET` N − 1 or `rk = N`.

## 2. `ROW_NUMBER` and `RANK` get ties wrong

On 100, 100, 90, `ROW_NUMBER` gives 1, 2, 3, so number 2 is someone earning 100. `RANK` puts the first two at 1 and jumps to 3, so filtering on `rk = 2` finds no rows. `DENSE_RANK` gives 1, 1, 2 with no gap, and rank 2 is 90 as it should be.

## 3. Return one NULL row when there is only one salary

If everyone earns 100, a bare `LIMIT 1 OFFSET 1` returns 0 rows. Placed as a subquery inside `SELECT`, the empty result becomes a single NULL. In way 2, `MAX()` over no rows also gives NULL, which is why `MAX` is there even though every `rk = 2` row has the same salary.

## Follow-up questions

- **What about the second highest per department?** `DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC)`.
- **What if some salaries are NULL?** PostgreSQL sorts NULL first with `DESC`, so NULL takes rank 1. Add `WHERE salary IS NOT NULL`.
- **Trap:** Without `DISTINCT`, `OFFSET 1` skips one 100 row and returns the other. Test data with no equal salaries won't reveal it.
