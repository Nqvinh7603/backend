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
  wrong:
    - "`EXISTS` can still run as a hash semi-join, and the optimizer often gives both forms the same plan."
    - "`JOIN` uses the index on `orders.customer_id` as usual."
    - "The optimizer usually turns `EXISTS` into a semi-join, not a per-row re-run. The reason to pick it is meaning, not timing."
---

## Short answer

Choose by **meaning**: need the other table's columns, use `JOIN`; only need "does one exist", use `EXISTS`/`IN` (no duplicated rows); "none exists", use `NOT EXISTS`. Modern databases often run **the same plan**.

```mermaid
flowchart TD
  Q["What do you need<br/>from the other table?"] -->|"its columns"| J["JOIN"]
  Q -->|"just a match"| E["EXISTS / IN<br/>semi-join"]
  Q -->|"no match"| N["NOT EXISTS<br/>NULL-safe"]
```



**3 points to say:**

1. Need columns: `JOIN`; check existence: `EXISTS`.
2. Non-existence: `NOT EXISTS`, avoid `NOT IN`.
3. Decide from the plan, not folklore.

## 1. When do you use which?

Like a roll call: to know "has anyone arrived", seeing one person is enough (`EXISTS`); you don't list everyone (`JOIN`).

| Need | Write | Why |
|---|---|---|
| Columns from the other table | `JOIN` | need data from both sides |
| At least one exists | `EXISTS` / `IN` | stops at the first match, no duplicates |
| None exists | `NOT EXISTS` | `NOT IN` is wrong with NULLs |

## 2. Why not use `JOIN` to check existence?

```sql
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
-- one row per customer; with JOIN a customer with 5 orders gives 5 rows, needing DISTINCT
```

## 3. Why avoid `NOT IN`?

If the subquery returns a single NULL, `NOT IN` **returns no rows at all**, because comparing with NULL is always "unknown". `NOT EXISTS` doesn't have that problem.

## Follow-up questions

- **Are subqueries always slower than JOIN?** No; that comes from MySQL 5.x, and today's planners turn them into semi-joins.
- **`IN` with tens of thousands of values from Java?** Use `= ANY(?)` with an array, or a temp table.
- **Trap:** "`EXISTS` is always faster than `IN`." They usually get the same plan; check `EXPLAIN`.
