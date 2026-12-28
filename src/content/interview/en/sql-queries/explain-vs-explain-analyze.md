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

`EXPLAIN` prints the plan the database intends to use, with estimated numbers, and doesn't run the statement. `EXPLAIN ANALYZE` **really runs it** and adds the actual time and row counts.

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

## 1. Multiply `actual time` by `loops` when reading a node

A plan is a tree, read from the most indented node outward. Each node in PostgreSQL has two groups of numbers: the first is the estimate, and the second appears only with `ANALYZE`:

```text
Index Scan using customer_pkey on customer  (cost=0.43..8.45 rows=1)
                                            (actual time=0.5..0.6 rows=1 loops=37)
```

At 0.6 ms this node looks fast. But that is the average for one pass and it ran 37 times, so the total is about 0.6 × 37 ≈ 22 ms. `cost` is a relative unit the planner uses to compare plans, and it doesn't convert to milliseconds.

## 2. Compare estimated `rows` with actual `rows`

In the node above both numbers are 1, so the planner guessed right. If it estimates 1 and gets 50,000, it may have picked a nested loop for an amount of data that needed a hash join. Run `ANALYZE <table>` to refresh the statistics and look at the plan again.

## 3. `EXPLAIN ANALYZE DELETE` deletes real data

To measure the statement the database has to run it, and it doesn't roll back on its own. For `UPDATE` or `DELETE` in PostgreSQL, wrap it like this:

```sql
BEGIN;
EXPLAIN ANALYZE DELETE FROM orders WHERE created_at < '2020-01-01';
ROLLBACK;   -- without this line the rows are really deleted
```

The affected rows stay locked until the `ROLLBACK`, so avoid trying large statements on production.

Add `BUFFERS` to see how many pages a node read from PostgreSQL's cache and how many from outside it. Since PostgreSQL 18, `EXPLAIN ANALYZE` prints this by default.

## Follow-up questions

- **When is plain `EXPLAIN` enough?** When the statement is too slow to finish, or you only want to know whether an index is used.
- **What do you read in MySQL?** The columns `type` (`const` is very good, `ALL` is a full table scan), `key`, `rows` and `Extra`.
- **Trap:** Reading `cost=8.45` as 8.45 milliseconds puts a wrong number in your report. The real time is in `actual time`.
