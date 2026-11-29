---
title: "How do EXPLAIN and EXPLAIN ANALYZE differ, and how do you read an execution plan?"
level: junior
access: free
order: 510
subtopic: query-tuning
tags: [explain, query-execution]
posts: [sql-chay-the-nao-va-execution-plan, database-phan-3]
related: [planner-row-estimate-statistics, covering-index-and-scan-types, slow-query-investigation-sql]
---

## Short answer

`EXPLAIN` shows the plan the planner **intends** to run, with **estimated** cost and rows, without running the statement. `EXPLAIN ANALYZE` **really runs it** and adds the **actual** time and rows per node. Because it runs for real, wrap `UPDATE/DELETE` in a transaction and `ROLLBACK`.

## 1. Where does the plan come from?

A statement goes: parser → rewriter → **planner** (uses statistics to choose scans, join algorithms and join order by cost) → executor. The plan is a tree; read it **from the innermost leaf upwards**.

## 2. How do you read a node?

```text
Nested Loop  (cost=0.85..120.4 rows=37 width=48) (actual time=0.05..0.9 rows=37 loops=1)
  -> Index Scan using customer_pkey on customer c  (cost=0.43..8.45 rows=1 width=24)
                                                   (actual time=0.5..0.6 rows=1 loops=37)
```

- **`cost=0.43..8.45`**: relative units, not ms; first number to the first row, second the total.
- **`rows`, `width`**: estimated rows and bytes per row.
- **`actual time=0.5..0.6`**: ms to the first and last row, **per loop**.
- **`loops=37`**: ran 37 times, so total ≈ 0.6 × 37 ≈ 22 ms.

## 3. What does `BUFFERS` add?

`EXPLAIN (ANALYZE, BUFFERS)` shows whether pages came from cache (`shared hit`) or disk (`read`), often more telling than time. Since **PostgreSQL 18**, `EXPLAIN ANALYZE` prints it by default.

## 4. What do you read in MySQL?

| Column | Meaning |
|---|---|
| `type` | Best → worst: `system/const` → `eq_ref` → `ref` → `range` → `index` → `ALL` |
| `key`, `rows` | Index used and estimated rows |
| `Extra` | `Using index`, `Using filesort`, `Using temporary` |

MySQL 8.0.18+ has `EXPLAIN ANALYZE` and `EXPLAIN FORMAT=TREE`.

## Summary

- `EXPLAIN` = estimates; `EXPLAIN ANALYZE` = real execution.
- Writes: wrap in a transaction and `ROLLBACK`.
- Multiply `actual time` by `loops`.
- Compare estimated and actual `rows` to catch bad statistics.
- `BUFFERS` tells cache hits from disk reads.

## Follow-up questions

- **Most common plan-reading mistake?** Forgetting to multiply by `loops`.
- **How do you read long plans?** explain.depesz.com or pev2.
- **Trap:** "`cost` is milliseconds." It's an abstract unit, only for comparing plans.
