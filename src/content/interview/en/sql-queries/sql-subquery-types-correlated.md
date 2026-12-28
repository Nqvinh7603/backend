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

A subquery is a `SELECT` inside another statement. A correlated subquery uses a column of the outer query, so logically it reruns for every outer row. A plain subquery runs once on its own.

```mermaid
flowchart TD
  Q["Outer query"] -->|"plain subquery"| I["Runs once<br/>independently"]
  Q -->|"correlated"| C["Uses outer columns<br/>logically per row"]
  C --> F["Planner often<br/>flattens into a join"]
```

**3 points to say:**

1. Four kinds: scalar, row, column, table.
2. Correlated uses outer-query columns.
3. `EXISTS` and `IN` are often turned into joins.

## 1. Four kinds of subquery: scalar, row, column, table

The names follow the shape of what the parentheses return, and that shape decides where the subquery can stand:

```sql
SELECT name, (SELECT AVG(salary) FROM employee) AS avg_all FROM employee;        -- scalar: 1 value
SELECT * FROM employee WHERE (dept_id, role) =
  (SELECT dept_id, role FROM employee WHERE id = 1);                             -- row: 1 row
SELECT * FROM employee WHERE dept_id IN (SELECT id FROM dept WHERE name = 'IT'); -- column: 1 column
SELECT * FROM (SELECT * FROM employee WHERE salary > 1000) AS t;                 -- table
```

## 2. A correlated subquery averages each person's own department

```sql
SELECT e.name, e.salary FROM employee e
WHERE e.salary > (SELECT AVG(salary) FROM employee
                  WHERE dept_id = e.dept_id);   -- e.dept_id comes from the outer query
```

Run the part in parentheses by itself and it fails, because there is no `e`. That is how you recognize a correlated subquery.

Whether the database really loops depends on the query. PostgreSQL usually turns `EXISTS` and `IN` into a semi join and reads each table once. For an `AVG` comparison like this one it keeps the subquery and reruns it for each employee, shown as a `SubPlan` in `EXPLAIN`. Oracle and SQL Server can rewrite this query as a join on their own.

## 3. Use a window function instead to read the table once

```sql
SELECT name, salary FROM (
  SELECT name, salary, AVG(salary) OVER (PARTITION BY dept_id) AS dept_avg FROM employee
) t WHERE salary > dept_avg;
```

Each department's average is computed once and attached to its rows. Prefer this for a large table on PostgreSQL. For a small one, pick whichever reads better.

## Follow-up questions

- **What if a scalar subquery returns two rows?** A runtime error. Add a condition that leaves one row, or use an aggregate.
- **What if a scalar subquery returns no rows?** It gives NULL, and the comparison with NULL drops the outer row without any warning.
- **Trap:** Guessing how often it runs from the way the SQL is written. Some queries become a join and some really loop, so check `loops` in `EXPLAIN ANALYZE`.
