---
title: "Subqueries, CTEs, recursive CTEs, window functions and temporary tables"
description: "When a subquery re-runs for every row, when a CTE is inlined or materialized, walking trees with WITH RECURSIVE and stopping cycles, window functions whose default frame gives wrong answers, top-N per group, de-duplication, when you need a temporary table; measured on PostgreSQL 18 with 1 million rows, plus how to review SQL an AI wrote."
date: 2026-11-19
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [cte, recursive-cte, window-function, subquery, temporary-table]
---

:::summary
```mermaid
flowchart TD
  N{"What do you need?"} -->|"one value, one condition"| SQ["Subquery: IN, EXISTS"]
  N -->|"split a long query into named steps"| CTE["CTE: WITH"]
  N -->|"trees, graphs"| R["WITH RECURSIVE + cycle guard"]
  N -->|"per-group values, keep every row"| W["Window: OVER (...)"]
  N -->|"large intermediate result, reused"| T["Temp table + ANALYZE"]
```

- A correlated subquery reruns per outer row: 200,000 rows take 9.7 s; rewritten as a JOIN, 127 ms.
- A CTE (`WITH`) names a step, it's **not** a temp table; used twice it gets materialized and can be hundreds of times slower.
- `WITH RECURSIVE` fetches a 5,000-node tree in one query; cyclic data needs a guard: a path, `CYCLE` or a depth limit.
- With `ORDER BY` in `OVER`, the default frame is `RANGE`: tied rows are summed together, silently.
- Temp tables have real statistics and indexes, but you must `ANALYZE` them yourself and they leak easily through connection pools.

**Read on if:** you write multi-step SQL reports, walk trees in the database, or review long AI-written SQL.
:::

::::sheet
### Subqueries that loop
A **correlated subquery** (one referencing the outer row) in `SELECT` re-runs **once per outer row**. Rewrite it as a JOIN against a pre-aggregated table.

| Outer rows | Correlated | JOIN pre-aggregated |
| --- | --- | --- |
| 2,000 | 307 ms | 98 ms |
| 200,000 | 9,684 ms | 127 ms |

### A CTE names a step
A **CTE** (`WITH`) lets you read a long query step by step; it is **not** a temp table. PostgreSQL 12+ inlines a CTE that's used once.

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

### WITH RECURSIVE walks a tree
An **anchor** (starting rows) `UNION ALL` a **recursive** part, looping until no new rows appear. A 5,000-node tree: one statement instead of 5,000 from Java.

```mermaid
flowchart TD
  A["Anchor: parent_id IS NULL"] --> R["Join category to previous round"]
  R --> Q{"New rows?"}
  Q -->|yes| R
  Q -->|no| E["Return result"]
```

### Window functions
Compute over a group while **keeping every row**. `OVER` has `PARTITION BY`, `ORDER BY` and a **frame** (which rows count for the current row).

- Ranking: `ROW_NUMBER`, `RANK`, `DENSE_RANK`
- Previous, next row: `LAG`, `LEAD`
- Runs after `WHERE`: wrap it to filter on it
- Top-N per group with an index: `LATERAL ... LIMIT` is faster

### When to use a temp table
A **temporary table** holds real data and indexes; good for multi-step batches and reports. The cost: it lives per connection.

| | CTE | Temp table |
| --- | --- | --- |
| Index on intermediate result | No | Yes |
| Reuse | Within one statement | Many statements, same session |
| Fits | Queries in a request | Batches, heavy reports |

### Remember
- `NOT IN` meeting a NULL returns nothing; use `NOT EXISTS`.
- A CTE used twice gets materialized: filters aren't pushed in.
- PostgreSQL before 12 always materialized CTEs.
- MySQL stops a recursive CTE at 1,000 iterations.
### Interview points
- CTE vs subquery? → Same result; CTEs read better and allow recursion.
- `SUM() OVER (ORDER BY day)` looks odd? → Default RANGE frame; use `ROWS`, add `id`.
- A CTE hundreds of times slower after refactoring? → Materialized; move the filter inside.
### Common mistakes
- Cyclic data: a recursive CTE runs forever on PostgreSQL.
- Forgetting to `ANALYZE` a temp table: planner guesses 1,659 rows, not 50.
- Temp tables leaking through the pool; use `ON COMMIT DROP`.
::::

## 1. The problem

A report "the customer's largest order, next to each order" takes 0.3 s for 2,000 orders and **9.7 s** for 200,000. Rewritten as one JOIN, the same result takes 127 ms. No error anywhere, just steps split the wrong way.

## 2. Key idea

You write the **result** you want; the database picks **how to run it**. How you split the steps decides whether the optimizer sees the whole query or runs blind pieces. Write the readable version first, then open `EXPLAIN ANALYZE` to check the plan does what you think.

| Trap | Symptom | Root cause |
| --- | --- | --- |
| Repeated subquery | time grows with outer rows | `SubPlan` runs once per row |
| Materialized CTE | a readability refactor is hundreds of times slower | the CTE is used twice; conditions aren't pushed inside |
| Endless recursion | runs until timeout | the tree data has a cycle |
| `RANGE` frame | odd running totals on days with two orders | tied rows count as "the current row" |

| Tool | Use when | Don't use when |
| --- | --- | --- |
| CTE (`WITH`) | splitting a long query into named steps | you want to "cache" a step for speed |
| `WITH RECURSIVE` | trees, graphs, generating date series | data may contain cycles you haven't guarded against |
| Window functions | ranking, running totals, comparing with the previous row | you need one row per group (`GROUP BY` suffices) |
| `LATERAL ... LIMIT` | top-N per group with an index in the right order | ranking the whole dataset |
| Temp tables | large, reused intermediate results, batches | OLTP requests, behind PgBouncer transaction mode |

## 3. In SQL

```sql
-- Fast: aggregate once and JOIN, instead of a subquery in SELECT
SELECT o.id, m.max_amount
FROM orders o
JOIN (SELECT customer_id, max(amount) AS max_amount
      FROM orders GROUP BY customer_id) m USING (customer_id);

-- Tree: one query, cycles stopped with CYCLE (PostgreSQL 14+)
WITH RECURSIVE sub AS (
  SELECT id, parent_id FROM node WHERE id = 1
  UNION ALL
  SELECT n.id, n.parent_id FROM node n JOIN sub s ON n.parent_id = s.id
) CYCLE id SET is_cycle USING path
SELECT id FROM sub WHERE NOT is_cycle;

-- Correct running total: state ROWS and a tie-breaker
SELECT day, amount,
       sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING) AS running
FROM ord;
```

Other databases: MySQL 8.0+ has CTEs, `WITH RECURSIVE` (stops at 1,000 iterations by default), window functions and `LATERAL`; SQL Server uses `CROSS APPLY` instead of `LATERAL`.

::::deep[Top-N per group, deduplication and temp tables]
- **Top-N per group**: `row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC, id)` then filter `rn <= 3`; or `LATERAL (... ORDER BY amount DESC LIMIT 3)` with an index on `(customer_id, amount DESC)`.
- **Deduplication**: number rows with `row_number()` over the duplicate key and delete `rn > 1`; always include a tie-breaker in `ORDER BY` so the result is deterministic.
- `last_value` with the default frame returns the current row; you need `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.
- **Temp tables**: autovacuum doesn't `ANALYZE` them, so run `ANALYZE` after loading. Use `ON COMMIT DROP`; behind PgBouncer transaction mode, a temp table can land on a different connection.
- Forcing a CTE plan: `AS MATERIALIZED` or `AS NOT MATERIALIZED` (PostgreSQL 12+).
::::

## 4. Working with AI

**Hand to AI:** drafting reports from business descriptions, generating test data with ties and NULLs, turning correlated subqueries into JOINs, explaining a long plan.

**Check yourself in AI-written code:**

- [ ] `OVER (ORDER BY ...)` for running totals has `ROWS` and a tie-breaker (`id`).
- [ ] `WITH RECURSIVE` has a guard: a path, `CYCLE` or a depth limit.
- [ ] No correlated subquery in `SELECT` over many outer rows (look for `SubPlan` in the plan).
- [ ] CTEs used twice or marked `MATERIALIZED` have had their plan checked.
- [ ] Every ranking or running-total query has a test with tied data.

## 5. Exercises

### Exercise 1: Review a running total

The AI wrote `SELECT id, day, amount, sum(amount) OVER (ORDER BY day) AS running FROM ord ORDER BY day` and says "tested, the total is right". Real data has several orders per day. Find the bug, give test data that proves it, fix it.

::::deep[Solution 1]
No frame is stated, so it's `RANGE ... CURRENT ROW`. Orders on the same `day` are all "the current row", so every order that day gets the whole day's total. The end-of-day total is still right, so the "total is right" test stays green.

Test data: one order of 10 on Nov 1, two orders of 20 and 30 on Nov 2. Expected running totals 10, 30, 60; actual 10, 60, 60.

Fix: `sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING)`.
::::

### Exercise 2: Read an incident after a "refactor only" PR

A PR "split the report query into CTEs for readability" is merged. The single-customer query goes from 0.2 ms to 90 ms; the new plan shows `CTE Scan on x` above `Seq Scan on orders (rows=1000000)`. The query uses CTE `x` twice. Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 2]
- **Diagnosis:** used twice, the CTE gets materialized: PostgreSQL computes all 1 million rows into an intermediate result before filtering by customer. The outer `customer_id = ?` isn't pushed inside.
- **15 minutes:** revert the PR or add `AS NOT MATERIALIZED`, and confirm with `EXPLAIN ANALYZE` that the plan returns to an Index Scan.
- **Root fix:** move the filter into the CTE. Add to the review checklist: CTEs used twice must come with a plan.
::::

## Summary

- Correlated subqueries slow down with outer rows; rewrite as a JOIN against an aggregate.
- CTEs used twice get materialized; check the plan.
- `WITH RECURSIVE` always has a depth limit, a path or `CYCLE`.
- Running totals state `ROWS` and a tie-breaker; beware the default `RANGE`.
- Temp tables need `ANALYZE` and reliable cleanup.

Further reading: [SQL exercises: JOIN and GROUP BY](/en/posts/bai-tap-sql-join-group-by).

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
