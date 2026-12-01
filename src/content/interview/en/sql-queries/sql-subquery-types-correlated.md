---
title: "What is a subquery, and what kinds are there? How does a correlated subquery differ from a regular one?"
level: junior
access: free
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
---

## Short answer

A **subquery** is a `SELECT` nested inside another SQL statement; by **result shape** there are four kinds: **scalar**, **row**, **column**, **table**. A **correlated subquery** **references a column of the outer query**, so logically it reruns for each outer row; a plain subquery runs independently.

```mermaid
flowchart TD
  Q["Outer query"] -->|"plain subquery"| I["Runs once<br/>independently"]
  Q -->|"correlated"| C["Uses outer columns<br/>logically per row"]
  C --> F["Planner often<br/>flattens into a join"]
```

**3 points to say:**

1. A subquery is a **nested `SELECT`**; four kinds by result: **scalar, row, column, table**.
2. **Correlated** uses outer columns and logically **reruns for every outer row**.
3. The planner often **flattens** it into a join; alternatives are **window functions** or **`LATERAL`**.

## 1. What do the four kinds look like?

```sql
SELECT name, (SELECT AVG(salary) FROM employee) AS avg_all FROM employee;       -- scalar
SELECT * FROM employee WHERE (dept_id, role) = (SELECT dept_id, role
                                                FROM employee WHERE id = 1);    -- row
SELECT * FROM employee WHERE dept_id IN (SELECT id FROM dept WHERE name = 'IT'); -- column
SELECT * FROM (SELECT * FROM employee WHERE salary > 1000) AS t;                -- table
```

A subquery in `FROM` is also called a **derived table**; MySQL and PostgreSQL before 16 require an alias (`AS t`).

## 2. What is a correlated subquery?

"Employees paid more than the average of **their own department**":

```sql
SELECT e.name, e.salary FROM employee e
WHERE e.salary > (SELECT AVG(salary) FROM employee
                  WHERE dept_id = e.dept_id);          -- e.dept_id comes from the outer query
```

| Criterion | Regular subquery | Correlated |
|---|---|---|
| Uses outer columns | No | Yes |
| Runs on its own | Yes | No |
| Logically | Computed once | Recomputed per outer row |

"Logically" because modern planners usually rewrite it into a join or semi-join; it only really loops when it can't be flattened.

## 3. Is there an alternative?

The query above as a **window function** reads the table once:

```sql
SELECT name, salary FROM (
  SELECT name, salary, AVG(salary) OVER (PARTITION BY dept_id) AS dept_avg FROM employee
) t WHERE salary > dept_avg;
```

When the subquery must return several columns, or a "top N" per outer row, use `LATERAL` (PostgreSQL, MySQL 8.0.14+).

## Follow-up questions

- **A scalar subquery returns two rows?** A runtime error ("more than one row returned"); add a condition, `LIMIT 1` or an aggregate.
- **A scalar subquery returns no rows?** It yields `NULL`, and comparing with `NULL` silently drops that row.
- **When is a correlated subquery in `SELECT` slow?** When the correlated column has no index: each outer row is one scan.
- **Trap:** "A correlated subquery always runs N times." That's the logical meaning; the real plan is often a semi-join.
