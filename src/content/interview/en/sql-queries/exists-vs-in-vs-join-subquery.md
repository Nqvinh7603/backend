---
title: "To filter by another table, use EXISTS, IN or JOIN? Are correlated subqueries always slow?"
level: mid
access: pro
order: 160
tags: [subquery, join, performance]
posts: [join-algorithm-va-partition, cte-de-quy-window-function-va-bang-tam]
related: [sql-null-pitfalls-not-in-avg, cte-vs-subquery-materialization, join-algorithms-nested-loop-hash-merge]
---

## Short answer

Choose by **meaning** first: need the other table's columns, use `JOIN`; only need "does one exist", use `EXISTS` or `IN` (a **semi-join**, no row multiplication); "none exists", use `NOT EXISTS` (NULL-safe). PostgreSQL and MySQL 8 often rewrite all three into **the same plan**, so a correlated subquery isn't slow by default.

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

## Summary

- Need columns: `JOIN`. Existence: `EXISTS`/`IN`. Non-existence: `NOT EXISTS`.
- A semi-join doesn't multiply rows, no `DISTINCT` needed.
- Modern optimizers often produce the same plan.
- Decide from the plan (`SubPlan` vs `Semi Join`), not folklore.

## Follow-up questions

- **What about `IN` with tens of thousands of constants from Java?** Use `= ANY(?)` with an array, or a temp table.
- **Which anti-join is fastest?** `NOT EXISTS` and `LEFT JOIN ... IS NULL` usually share a plan; avoid `NOT IN`.
- **What kinds of subqueries are there?** Scalar, row, column, table; correlated or not is a separate axis: see the question on subquery types.
- **Trap:** "Subqueries are always slower than JOINs." That's experience from old MySQL.
