---
title: "How do EXPLAIN and EXPLAIN ANALYZE differ, and how do you read an execution plan?"
level: junior
access: pro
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
  wrong:
    - "That is `EXPLAIN` without `ANALYZE`. With `ANALYZE` the statement is really executed to measure it."
    - "You do get actual timings, but there is no automatic rollback. The deleted rows are gone."
    - "`EXPLAIN ANALYZE` accepts INSERT, UPDATE and DELETE too, and really runs them."
---

## Short answer

`EXPLAIN` shows the **plan** the database intends to run, with **estimated** numbers, without running the statement. `EXPLAIN ANALYZE` **really runs it** and adds the **actual** time and row counts.

```mermaid
flowchart TD
  S["SQL statement"] --> P["Planner picks a plan<br/>from statistics"]
  P -->|"EXPLAIN"| E["Plan + estimates<br/>not executed"]
  P -->|"EXPLAIN ANALYZE"| A["Really runs<br/>actual time, rows"]
  A --> C["Compare estimated<br/>vs actual rows"]
```


**3 points to say:**

1. `EXPLAIN ANALYZE` runs it: wrap in a transaction, then `ROLLBACK`.
2. Multiply `actual time` by `loops`.
3. Estimates far from actuals: bad statistics.

## 1. What is a plan?

Like route directions: `EXPLAIN` is the planned route, `EXPLAIN ANALYZE` drives it and times each leg. A plan is a tree; read it **from the innermost node outward**.

## 2. How do you read a node?

```text
Index Scan using customer_pkey on customer  (cost=0.43..8.45 rows=1)
                                            (actual time=0.5..0.6 rows=1 loops=37)
```

- **`cost`**: relative units for comparing plans, not milliseconds.
- **`rows`**: estimated rows versus actual.
- **`loops=37`**: ran 37 times, total ≈ 0.6 × 37 ≈ 22 ms.

## 3. How do you measure `UPDATE`/`DELETE` safely?

```sql
BEGIN;
EXPLAIN ANALYZE DELETE FROM orders WHERE created_at < '2020-01-01';
ROLLBACK;   -- without this line the rows are really deleted
```

Add `BUFFERS` to see whether data came from cache or disk (PostgreSQL 18 prints it by default).

## Follow-up questions

- **Most common plan-reading mistake?** Forgetting to multiply by `loops`.
- **What do you read in MySQL?** Columns `type` (best `const`, worst `ALL`), `key`, `rows`, `Extra`.
- **Trap:** "`cost` is in milliseconds." It's an abstract unit, only for comparing plans.
