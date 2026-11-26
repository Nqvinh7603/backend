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

Choose by semantics first: need columns from the other table → `JOIN`; only need "does a match exist" → `EXISTS` or `IN` (a semi-join, no row multiplication); "no match exists" → `NOT EXISTS` (NULL-safe). Modern optimizers in PostgreSQL and MySQL 8 often rewrite all three into the same plan, so correlated subqueries are not slow by default.

## Deep dive

```sql
-- Customers with at least one order in 2024
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o
              WHERE o.customer_id = c.id AND o.created_at >= '2024-01-01');
```

A `JOIN` version returns each customer once per order and needs `DISTINCT` — extra sort/hash work that also hides bugs. `EXISTS`/`IN` stop at the first matching row.

**Correlated subqueries:** semantically "re-run for each outer row", but the planner usually turns `EXISTS`/`IN` into a semi-join (hash, or nested loop with an index). They *are* slow when:

- It's a scalar subquery in `SELECT` with no index on the correlated column → one scan per row.
- MySQL 5.x with `IN (subquery)` (before semi-join optimization) — the origin of the old advice "always rewrite IN as JOIN".
- An aggregate or `LIMIT` inside prevents the planner from flattening it.

How to decide on a rewrite: read `EXPLAIN ANALYZE`. If you see a `SubPlan` with `loops` equal to the outer row count and each loop scanning a lot, rewrite as a join against a pre-aggregated set, an indexed `LATERAL`, or a window function. If you see `Hash Semi Join`/`Nested Loop Semi Join`, keep it for readability.

## Tips & follow-ups

- Huge constant `IN` lists (tens of thousands of ids from Java): use `= ANY(?)` with an array, or a temp table.
- Follow-up: "Which anti-join is fastest?" → `NOT EXISTS` and `LEFT JOIN ... IS NULL` usually get the same plan; avoid `NOT IN`.
- "Measure with the plan, not folklore" is a senior attitude.
- **Common misconception:** "subqueries are always slower than JOINs" — folklore from old MySQL, no longer generally true.
