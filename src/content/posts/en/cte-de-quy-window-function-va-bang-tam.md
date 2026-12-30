---
title: "Subqueries, CTEs, recursive CTEs, window functions and temporary tables"
description: "A report takes 0.3 seconds for 2,000 orders and 9.7 seconds for 200,000; rewritten, it takes 127 ms. From there we go through subqueries, CTEs, a category tree, window functions and temporary tables, with timings from PostgreSQL 18."
date: 2026-11-19
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [cte, recursive-cte, window-function, subquery, temporary-table]
---

:::summary
A subquery inside `SELECT` runs again for every row, so aggregating first and joining is usually much faster. A CTE makes a long query easier to read, but use it twice and PostgreSQL computes all of it first, so a condition outside can't get in. When you walk a tree, guard against a loop in the data; when you rank rows, add a column that decides between equal ones.
:::

::::sheet
### Correlated subqueries are slow with many rows
A **correlated subquery** uses an outer query column, so it runs again for every row. Use `GROUP BY` first, then `JOIN`.

| Outer rows | Correlated subquery | GROUP BY then JOIN |
| --- | --- | --- |
| 2,000 | 307 ms | 98 ms |
| 200,000 | 9,684 ms | 127 ms |

### CTEs split a long SQL query into steps
A **CTE**, written with `WITH`, names each step of a query. Since PostgreSQL 12, a CTE used once is inlined into the main query.

```sql
WITH paid AS (
  SELECT customer_id, sum(amount) AS total
  FROM orders WHERE status = 'PAID'
  GROUP BY customer_id
)
SELECT c.name, p.total
FROM customer c JOIN paid p
  ON p.customer_id = c.id;
```

### WITH RECURSIVE walks tree-shaped data
The anchor part gets the starting rows, and the recursive part gets their children until none are left. A 5,000-node tree needs one statement.

```mermaid
flowchart TD
  A["Anchor: parent_id IS NULL"] --> R["Join category to previous round"]
  R --> Q{"New rows?"}
  Q -->|yes| R
  Q -->|no| E["Return result"]
```

### Window functions compute per group and keep every row
A **window function** computes over a group of rows without merging them. The **frame** decides which rows count for the current row.

- `ROW_NUMBER`, `RANK` and `DENSE_RANK` rank rows
- `LAG` and `LEAD` read the previous and next row
- To filter on the result, wrap the query
- With an index, `LATERAL ... LIMIT` is faster for top-N per group

### Choosing a CTE or a temporary table
A temporary table stores real data and can be indexed, so it suits multi-step batches. It exists until the connection closes.

| | CTE | Temp table |
| --- | --- | --- |
| Index on intermediate result | No | Yes |
| Reuse | Within one statement | Many statements, same session |
| Fits | Queries in a request | Batches, heavy reports |

### Remember
- `NOT IN` returns nothing if the subquery has a NULL, so use `NOT EXISTS`.
- A CTE used twice is materialized, so outside filters aren't pushed in.
- PostgreSQL before 12 always materialized CTEs.
- MySQL raises an error after 1,000 recursive iterations.
### Interview points
- How does a CTE differ from a subquery? → Same result, but CTEs read better and allow recursion.
- Why does `SUM() OVER (ORDER BY day)` add same-day rows together? → The default frame is `RANGE`; switch to `ROWS`.
- Why can a CTE make a query slower? → It was materialized, so move the filter inside.
### Common mistakes
- Not guarding against cycles, so PostgreSQL runs a recursive CTE forever.
- Forgetting to `ANALYZE` a temp table, so row estimates are wrong.
- Forgetting `ON COMMIT DROP`, so temp tables stay on pooled connections.
::::

A report has to print each order, and next to it that customer's largest order:

```sql
SELECT o.id,
       (SELECT max(x.amount) FROM orders x WHERE x.customer_id = o.customer_id) AS max_amount
FROM orders o;
```

With 2,000 orders it takes 0.3 seconds, with 200,000 it takes 9.7 seconds. The query in parentheses refers to the outer `o.customer_id`, which makes it a correlated subquery, and it runs once per order. In the plan this shows up as `SubPlan`.

## Replace a correlated subquery with a JOIN on GROUP BY results

**Compute every customer's maximum in one `GROUP BY`, then `JOIN` it, instead of recomputing it for each order.**

```sql
SELECT o.id, m.max_amount
FROM orders o
JOIN (SELECT customer_id, max(amount) AS max_amount
      FROM orders GROUP BY customer_id) m USING (customer_id);
```

The same 200,000 orders take 127 ms, because `orders` is aggregated only once. Before, a customer with 40 orders had the same answer computed 40 times.

A correlated subquery is still fine when the outer query returns a few dozen rows. To check only whether a matching row exists, keep using `EXISTS`.

## Avoid materializing a CTE that is used twice

**When a CTE is used twice, PostgreSQL computes all of it first, so a filter placed outside is applied too late.**

A CTE is a named step, written with `WITH`. Since PostgreSQL 12, a CTE used once is folded into the main query. Used twice, it is computed into an intermediate result (materialized) and then read.

A "refactor only" PR used the CTE `x` twice and took a single-customer lookup from 0.2 ms to 90 ms. The plan had `CTE Scan on x` over `Seq Scan on orders (rows=1000000)`: it read a million rows before filtering on `customer_id = ?`.

- The fix: move the condition inside the CTE.
- In a hurry: write `AS NOT MATERIALIZED` and run `EXPLAIN ANALYZE` to see whether the Index Scan is back.

## Walk a category tree with WITH RECURSIVE

**A CTE can refer to itself, so one SQL statement can fetch a whole category tree, however deep it goes.**

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id FROM node WHERE id = 1
  UNION ALL
  SELECT n.id, n.parent_id FROM node n JOIN sub s ON n.parent_id = s.id
) CYCLE id SET is_cycle USING path
SELECT id FROM sub WHERE NOT is_cycle;
```

1. The part above `UNION ALL` fetches the starting row, here category 1.
2. The part below fetches the children of the rows just found, and repeats until nothing new turns up.
3. `CYCLE` (PostgreSQL 14 and later) stops the loop if someone makes a category the child of its own grandchild. Without it the query runs forever.

A tree of 5,000 nodes takes one query instead of one per node from Java. MySQL has no `CYCLE` but stops with an error after 1,000 rounds, or you can limit a depth column in `WHERE`.

## Get each customer's three largest orders with ROW_NUMBER

**To keep individual orders and still compute per group, use a window function, because `GROUP BY` squeezes each customer into one row.**

```sql
SELECT * FROM (
  SELECT o.*, row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC, id) AS rn
  FROM orders o
) t
WHERE rn <= 3;
```

- The extra layer is needed because window functions run after `WHERE`.
- `id` at the end of `ORDER BY` fixes the order of two equal amounts. Without it, each run may give a different result.
- To find surplus rows to delete, partition by the duplicated columns and take `rn > 1`.

This still numbers every order. With an index on `(customer_id, amount DESC, id)`, go customer by customer and take three rows with `CROSS JOIN LATERAL (... LIMIT 3)`, more than ten times faster when I measured it.

## Use a temporary table for large intermediate results

**A temporary table suits a large intermediate result that several statements reuse, usually in a nightly job.**

- You can index it.
- Run `ANALYZE` yourself after loading, because autovacuum doesn't touch temporary tables. When that was forgotten, the planner guessed 1,659 rows for a result of 50.
- Don't use one in a user-facing request. It lives as long as its connection, so it is still there after the connection returns to the pool. Create it with `ON COMMIT DROP`.

## Exercises

### Exercise 1: Find the bug in a SUM() OVER (ORDER BY) running total

The AI wrote the query below and says "tested, the total is right". Real data has several orders on the same day. Find the bug, think of data that exposes it, then fix it.

```sql
SELECT id, day, amount, sum(amount) OVER (ORDER BY day) AS running
FROM ord
ORDER BY day;
```

::::deep[Solution 1]
Try one order of 10 on November 1 and two orders of 20 and 30 on November 2. The right running total is 10, 30, 60. This query gives 10, 60, 60.

With an `ORDER BY` in `OVER` and nothing said about where to stop, the database defaults to `RANGE`: all rows with the same `day` count as equals and are added together. The last number of each day is still right, so a test that only looks at the total sees nothing.

```sql
SELECT day, amount,
       sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING) AS running
FROM ord;
```

`ROWS` adds row by row, and `id` decides which one comes first. The same default makes `last_value` look only as far as the current row and its equals, so it doesn't return the last row of the whole group as many people expect.
::::

## Useful phrases for interviews

- "I use common table expressions to break a long report into named steps."
- "The correlated subquery ran once per outer row, so it scaled linearly with the data."
- "Because the CTE was referenced twice, Postgres materialized it and couldn't push the filter down."
- "Since version 12, a CTE that's used once is inlined into the outer query."
- "Without cycle detection, one bad parent_id makes the recursive query run forever."
- "The default window frame is RANGE, so ties were summed together."
- "A running total needs ROWS and a unique tiebreaker in ORDER BY."
- "For top-N per group, LATERAL with LIMIT beat ROW_NUMBER by more than ten to one."
- "Temporary tables aren't analyzed by autovacuum, so I run ANALYZE right after loading them."
