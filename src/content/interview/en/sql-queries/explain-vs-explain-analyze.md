---
title: "How do EXPLAIN and EXPLAIN ANALYZE differ, and how do you read an execution plan?"
level: junior
access: free
order: 510
subtopic: query-tuning
tags: [explain, query-execution]
posts: [sql-chay-the-nao-va-execution-plan, database-phan-3]
related: [planner-row-estimate-statistics, covering-index-and-scan-types, slow-query-investigation-sql]
quiz:
  question: "You run `EXPLAIN ANALYZE DELETE FROM orders WHERE created_at < '2020-01-01'` on production. What happens?"
  options:
    - "It only prints the estimated plan; no rows are deleted"
    - "It prints the plan with actual timings, then rolls back automatically for safety"
    - "The DELETE really runs and removes rows, unless you wrap it in `BEGIN` ... `ROLLBACK`"
    - "It errors, because `EXPLAIN ANALYZE` only works with `SELECT`"
  answer: 2
  why: "`EXPLAIN ANALYZE` actually executes the statement to measure it, so the DELETE really deletes and nothing rolls back on its own. To measure safely use `BEGIN; EXPLAIN ANALYZE ...; ROLLBACK;`; only plain `EXPLAIN` does not run the statement."
---

## Short answer

`EXPLAIN` shows the plan the planner **intends** to run, with **estimated** cost and row counts, without executing it. `EXPLAIN ANALYZE` **actually runs** the statement and adds the **actual** time and row count of every node.

```mermaid
flowchart TD
  S["SQL statement"] --> P["Planner picks a plan<br/>from statistics"]
  P -->|"EXPLAIN"| E["Plan + estimates<br/>not executed"]
  P -->|"EXPLAIN ANALYZE"| A["Really runs<br/>actual time, rows"]
  A --> C["Compare estimated<br/>vs actual rows"]
```

**3 points to say:**

1. **`EXPLAIN`** = estimates; **`EXPLAIN ANALYZE`** = real execution, so wrap `UPDATE/DELETE` in a **transaction and `ROLLBACK`**.
2. Multiply **`actual time` by `loops`**; estimated `rows` far from actual usually means **bad statistics**.
3. Add **`BUFFERS`** to see whether data came from cache (hit) or disk.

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

## Follow-up questions

- **Most common plan-reading mistake?** Forgetting to multiply by `loops`.
- **How do you read long plans?** explain.depesz.com or pev2.
- **Trap:** "`cost` is milliseconds." It's an abstract unit, only for comparing plans.
