---
title: "How do EXPLAIN and EXPLAIN ANALYZE differ, and how do you read an execution plan?"
level: junior
access: free
order: 400
tags: [explain, query-execution]
posts: [sql-chay-the-nao-va-execution-plan, database-phan-3]
related: [planner-row-estimate-statistics, covering-index-and-scan-types, slow-query-investigation-sql]
---

## Short answer

`EXPLAIN` shows the plan the planner *intends* to run, with estimated costs and row counts, without executing the statement. `EXPLAIN ANALYZE` actually runs it and adds the *actual* time and row counts for each node. Because it really executes, wrap `UPDATE/DELETE` in a transaction and `ROLLBACK`.

## Deep dive

A SQL statement goes through: parser → rewriter → **planner/optimizer** (uses statistics to pick scan methods, join algorithms and join order by cost) → executor. The plan is a tree; read it from the innermost leaves upward.

```text
Nested Loop  (cost=0.85..120.4 rows=37 width=48) (actual time=0.05..0.9 rows=37 loops=1)
  -> Index Scan using idx_orders_cust on orders o  (cost=0.43..20.1 rows=37 ...) (actual ... rows=37 loops=1)
  -> Index Scan using customer_pkey on customer c  (cost=0.43..8.45 rows=1 width=24)
                                                   (actual time=0.5..0.6 rows=1 loops=37)
```

- `cost=0.43..8.45`: relative cost units (not ms); the first number is the cost to the first row, the second the total.
- `rows`, `width`: estimated row count and bytes per row.
- `actual time=0.5..0.6`: ms to the first and last row, **per loop**.
- `loops=37`: the node ran 37 times → total ≈ 0.6 × 37 ≈ 22 ms, actual rows = 1 × 37.

Add `BUFFERS` (`EXPLAIN (ANALYZE, BUFFERS)`; since PostgreSQL 18 plain `EXPLAIN ANALYZE` prints it by default) to see pages served from cache (`shared hit`) vs disk (`read`) — often more telling than time.

**MySQL:** `EXPLAIN` is tabular; the `type` column from best to worst: `system/const` → `eq_ref` → `ref` → `range` → `index` (full index scan) → `ALL` (full table scan). Also check `key`, `rows`, `Extra` (`Using index`, `Using filesort`, `Using temporary`). MySQL 8.0.18+ has `EXPLAIN ANALYZE` and `EXPLAIN FORMAT=TREE`.

## Tips & follow-ups

- Always mention multiplying `actual time` by `loops`; it's the most common plan-reading mistake.
- Compare estimated and actual `rows` to spot bad statistics.
- Use tools like explain.depesz.com or pev2 for long plans.
- **Common misconception:** `cost` is in milliseconds — it's an abstract unit, only useful for comparing plans.
