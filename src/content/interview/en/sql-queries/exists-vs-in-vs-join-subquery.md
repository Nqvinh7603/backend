---
title: "To filter by another table, use EXISTS, IN or JOIN? Are correlated subqueries always slow?"
level: mid
access: pro
order: 270
subtopic: joins-subqueries
tags: [subquery, join, performance]
posts: [join-algorithm-va-partition, cte-de-quy-window-function-va-bang-tam]
related: [sql-null-pitfalls-not-in-avg, cte-vs-subquery-materialization, join-algorithms-nested-loop-hash-merge]
quiz:
  question: "You need customers who have ever ordered, one row per customer. Why is `EXISTS` a better fit than `JOIN orders`?"
  options:
    - "`EXISTS` is always faster than `JOIN` because it never uses a hash join"
    - "`JOIN` cannot use the index on `orders.customer_id`"
    - "`EXISTS` re-runs the subquery per row, so its timing is more predictable"
    - "`EXISTS` is a semi-join: it does not multiply rows, so no `DISTINCT` is needed"
  answer: 3
  why: "A customer with 5 orders yields 5 rows with `JOIN`, so you need `DISTINCT`; a semi-join only asks whether a match exists. On speed, modern optimizers often produce the same plan, so choose by meaning, not by rumors that one is faster."
---

## Short answer

Choose by **meaning** first: need the other table's columns → `JOIN`; only need "exists" → `EXISTS`/`IN` (a **semi-join**, no row multiplication); "does not exist" → `NOT EXISTS` (NULL-safe). PostgreSQL and MySQL 8 often rewrite them into **the same plan**.

```mermaid
flowchart TD
  Q["What do you need<br/>from the other table?"] -->|"its columns"| J["JOIN"]
  Q -->|"just a match"| E["EXISTS / IN<br/>semi-join"]
  Q -->|"no match"| N["NOT EXISTS<br/>NULL-safe"]
```

**3 points to say:**

1. Need columns → **`JOIN`**; existence check → **`EXISTS`/`IN`**: a semi-join does not multiply rows, no `DISTINCT` needed.
2. For non-existence use **`NOT EXISTS`**, because `NOT IN` returns no rows once the subquery contains a NULL.
3. Modern optimizers often produce **the same plan**; decide from the plan (**`SubPlan` vs `Semi Join`**), not from rumors.

## 1. When do you use which?

| Need | Write | Why |
|---|---|---|
| The other table's columns | `JOIN` | You need data from both sides |
| "At least one exists" | `EXISTS` / `IN` | Stops at the first match, no duplicates |
| "None exists" | `NOT EXISTS` | `NOT IN` is wrong when NULLs appear |

## 2. Why not use a `JOIN` to check existence?

```sql
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o
              WHERE o.customer_id = c.id AND o.created_at >= '2024-01-01');
-- Each customer appears once
```

With a `JOIN`, each customer repeats **once per order** and you need `DISTINCT`: extra sort/hash work, and it can hide bugs.

## 3. Are correlated subqueries slow?

Semantically they "re-run per outer row", but the planner usually turns `EXISTS`/`IN` into a semi-join. They're **really slow** when:

- It's a **scalar subquery in `SELECT`** and the correlated column has no index.
- It's **MySQL 5.x** with `IN (subquery)`: the origin of the old advice "always turn IN into JOIN".
- An **aggregate or `LIMIT`** inside prevents flattening.

## 4. How do you decide to rewrite?

Read `EXPLAIN ANALYZE`:

- A `SubPlan` with `loops` = number of outer rows, each scanning a lot: rewrite as a join to a pre-aggregated set, an indexed `LATERAL`, or a window function.
- A `Hash Semi Join` / `Nested Loop Semi Join`: keep it for readability.

## Follow-up questions

- **What about `IN` with tens of thousands of constants from Java?** Use `= ANY(?)` with an array, or a temp table.
- **Which anti-join is fastest?** `NOT EXISTS` and `LEFT JOIN ... IS NULL` usually share a plan; avoid `NOT IN`.
- **What kinds of subqueries are there?** Scalar, row, column, table; correlated or not is a separate axis: see the question on subquery types.
- **Trap:** "Subqueries are always slower than JOINs." That's experience from old MySQL.

::::deep[Inside: how semi-joins and anti-joins are executed]
**EXISTS** semantically stops at **the first matching row**; the inner `SELECT` list is ignored (`SELECT 1` and `SELECT *` are the same). **IN (subquery)** compares a value against the subquery's **result set**. For non-null columns the two give the same result, so the optimizer may choose the same strategy.

- **PostgreSQL**: `EXISTS`/`IN` become a **Semi Join** (Hash, Nested Loop or Merge), `NOT EXISTS` becomes an **Anti Join**. Up to version 18, `NOT IN` is **not** turned into an anti-join because of NULL semantics (version 19 starts converting it when it can prove neither side can be NULL, e.g. `NOT NULL` columns); the plan is a `SubPlan`, fast when hashed (`hashed SubPlan`, the inner set fits in `work_mem`), otherwise it scans the subquery **for every outer row**.
- **MySQL 8**: semi-joins choose by cost between **table pullout, FirstMatch, LooseScan, Materialization, Duplicate Weedout**; `NOT IN`/`NOT EXISTS` are turned into an **antijoin**, but for `NOT IN` only when neither side can be NULL. A subquery with `UNION`, `GROUP BY`/aggregates or `LIMIT` cannot be flattened.

In practice: `IN` is fast when the subquery returns a **small** set and the outer column is indexed; `EXISTS` is fast when the inner table has an **index on the correlated column**; otherwise let the optimizer choose and check the plan.
::::

::::deep[When a subquery is a better choice than a JOIN]
- **Aggregate first, then join** to avoid fan-out corrupting `SUM`:

```sql
SELECT c.id, c.name, o.total
FROM customer c
JOIN (SELECT customer_id, SUM(amount) AS total FROM orders GROUP BY customer_id) o
  ON o.customer_id = c.id;          -- a 1–1 join after aggregating, no row multiplication
```

- **Top-N per outer row**: `LATERAL (SELECT ... ORDER BY created_at DESC LIMIT 3)` with an index on `(customer_id, created_at)`.
- **Existence checks only**: `EXISTS` instead of `JOIN` + `DISTINCT`.
- **Comparing with an aggregate value**: `WHERE salary > (SELECT AVG(salary) FROM employee)`.

Conversely, when the result needs **columns from several tables**, `JOIN` is still clearest. The rule: write for meaning and readability, then let the plan tell you whether a rewrite is needed.
::::
