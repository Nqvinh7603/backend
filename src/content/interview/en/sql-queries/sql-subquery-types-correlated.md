---
title: "What is a subquery, and what kinds are there? How does a correlated subquery differ from a regular one?"
level: junior
access: pro
order: 230
subtopic: joins-subqueries
tags: [subquery, correlated-subquery, sql]
posts: [sql-chay-the-nao-va-execution-plan, cte-de-quy-window-function-va-bang-tam]
related: [exists-vs-in-vs-join-subquery, cte-vs-subquery-materialization, window-function-vs-group-by]
quiz:
  question: "The outer query is `SELECT ... FROM emp e`. Which subquery is a correlated subquery?"
  options:
    - "`WHERE salary > (SELECT AVG(salary) FROM emp WHERE active)`"
    - "`WHERE salary > (SELECT AVG(salary) FROM emp x WHERE x.dept = e.dept)`"
    - "`WHERE dept IN (SELECT id FROM dept d WHERE d.region = 'EU')`"
    - "`JOIN (SELECT dept, AVG(salary) a FROM emp GROUP BY dept) t ON ...`"
  answer: 1
  why: "A correlated subquery references a column of the outer query (`e.dept`), so logically it re-runs for each outer row. The others only use their own tables and run independently, once."
  wrong:
    - "This subquery only uses a column of its own inner `emp` (`active`) and never refers to `e`, so it runs once."
    - "The subquery refers only to its own `d`. The id list is computed once and used for every outer row."
    - "This is a derived table in `FROM`: computed once independently, then joined, with no mention of `e` inside."
---

## Short answer

A **subquery** is a `SELECT` inside another statement. A **correlated subquery** uses **a column of the outer query**, so logically it reruns for every outer row; a plain subquery runs once on its own.

```mermaid
flowchart TD
  Q["Outer query"] -->|"plain subquery"| I["Runs once<br/>independently"]
  Q -->|"correlated"| C["Uses outer columns<br/>logically per row"]
  C --> F["Planner often<br/>flattens into a join"]
```


**3 points to say:**

1. Four kinds: scalar, row, column, table.
2. Correlated uses outer-query columns.
3. The planner often turns it into a join.

## 1. What do the four kinds look like?

```sql
SELECT name, (SELECT AVG(salary) FROM employee) AS avg_all FROM employee;        -- scalar: 1 value
SELECT * FROM employee WHERE (dept_id, role) =
  (SELECT dept_id, role FROM employee WHERE id = 1);                             -- row: 1 row
SELECT * FROM employee WHERE dept_id IN (SELECT id FROM dept WHERE name = 'IT'); -- column: 1 column
SELECT * FROM (SELECT * FROM employee WHERE salary > 1000) AS t;                 -- table
```

## 2. What is a correlated subquery?

Like comparing each student with the average of **their own class**: for each student, you recompute that class's average.

```sql
SELECT e.name, e.salary FROM employee e
WHERE e.salary > (SELECT AVG(salary) FROM employee
                  WHERE dept_id = e.dept_id);   -- e.dept_id comes from the outer query
```

"Logically" because the planner often rewrites it as a join; it really loops only when it can't be flattened.

## 3. Is there an alternative?

The same task with a **window function** reads the table once:

```sql
SELECT name, salary FROM (
  SELECT name, salary, AVG(salary) OVER (PARTITION BY dept_id) AS dept_avg FROM employee
) t WHERE salary > dept_avg;
```

## Follow-up questions

- **A scalar subquery returns two rows?** A runtime error; add a condition or an aggregate.
- **A scalar subquery returns no rows?** It gives NULL, and comparing with NULL silently drops the row.
- **Trap:** "A correlated subquery always runs N times." That's the logical meaning; the real plan is often a join.
