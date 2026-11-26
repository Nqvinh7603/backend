---
title: "What is the logical processing order of a SELECT, and why can't WHERE use a SELECT alias?"
level: junior
access: free
order: 90
tags: [sql-basics, query-execution]
posts: [database-erd-join-group-by, sql-chay-the-nao-va-execution-plan]
related: [where-vs-having-group-by, window-function-vs-group-by, explain-vs-explain-analyze]
---

## Short answer

The logical order is `FROM`/`JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `DISTINCT` → `ORDER BY` → `LIMIT/OFFSET`. Aliases are created in the `SELECT` step; `WHERE` runs earlier so it can't "see" them, while `ORDER BY` runs later and can.

## Deep dive

```sql
SELECT customer_id, SUM(amount) AS total      -- 5
FROM orders                                   -- 1
WHERE status = 'PAID'                         -- 2  (filter rows)
GROUP BY customer_id                          -- 3
HAVING SUM(amount) > 1000                     -- 4  (filter groups)
ORDER BY total DESC                           -- 6  (alias OK)
LIMIT 10;                                     -- 7
```

Consequences worth remembering:

- `WHERE total > 1000` fails; repeat the expression, use `HAVING`, or wrap in a subquery/CTE and filter outside.
- Window functions (`ROW_NUMBER() OVER ...`) are evaluated in the `SELECT` step, so they can't appear in `WHERE`; "top N per group" requires wrapping in a subquery.
- MySQL and PostgreSQL relax the rules and accept aliases in `GROUP BY`/`HAVING`. That's an extension, not the standard.
- `LIMIT` is applied last, so a non-deterministic `ORDER BY` (no tie-breaker column) gives unstable pagination.

This is the **logical** order that defines semantics. The optimizer is free to execute **physically** in another way (push predicates down, use an index to skip sorting, reorder joins) as long as the result is the same. To see what actually runs, look at `EXPLAIN`.

## Tips & follow-ups

- Follow-up: "Should a condition go in `WHERE` or `HAVING`?" → if it doesn't depend on an aggregate, `WHERE`, so rows are filtered early.
- Distinguishing logical order from the physical plan scores points.
- Always add a unique tie-breaker (`id`) to `ORDER BY` when paginating.
- **Common misconception:** the database executes clauses in the order they are written — the optimizer often reorders everything.
