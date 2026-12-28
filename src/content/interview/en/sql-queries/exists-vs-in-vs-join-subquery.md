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

If you need columns from the other table, use `JOIN`. If you only need to know whether a match exists, use `EXISTS` or `IN`, which usually share a plan and don't multiply rows. For rows with no match, use `NOT EXISTS`.

```mermaid
flowchart TD
  Q["What do you need<br/>from the other table?"] -->|"its columns"| J["JOIN"]
  Q -->|"just a match"| E["EXISTS / IN<br/>semi-join"]
  Q -->|"no match"| N["NOT EXISTS<br/>NULL-safe"]
```

**3 points to say:**

1. Need columns: `JOIN`; check existence: `EXISTS`.
2. Non-existence: `NOT EXISTS`, avoid `NOT IN`.
3. To know which is faster, read the plan.

## 1. `JOIN orders` returns five rows for a customer with five orders

Marketing asks for a list of customers who have ever bought something. With `JOIN orders`, a customer with 5 orders appears 5 times. `EXISTS` asks exactly what you want to know:

```sql
SELECT c.* FROM customer c
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
-- one row per customer; with JOIN a customer with 5 orders gives 5 rows, needing DISTINCT
```

Databases call this a semi-join: one matching order is enough and nothing more is joined on. `IN (SELECT customer_id FROM orders)` gives the same result. You need `JOIN` once the report also wants the date or amount of each order.

## 2. Correlated subqueries usually become semi-joins

The subquery above refers to `c.id` from the outer query, so it looks as if it must rerun for every customer. In practice the optimizer usually turns it into a semi-join, and can still use a hash join or the index on `orders.customer_id`.

The kind that tends to be slow sits in the `SELECT` list, such as counting orders for each customer. PostgreSQL runs it once per row, so 10,000 customers means 10,000 runs. There, `GROUP BY` first and then join.

## 3. `NOT IN` returns nothing when the subquery has a NULL

One order with a NULL `customer_id` is enough for a `NOT IN` search for customers who never bought to return no rows. Comparing with NULL always gives "unknown", so no customer passes the condition. `NOT EXISTS` doesn't have this problem.

## Follow-up questions

- **Are subqueries always slower than `JOIN`?** No. That advice dates from when MySQL had no semi-joins, before 5.6.
- **What about `IN` with tens of thousands of values from Java?** In PostgreSQL use `= ANY(?)` with an array, or load them into a temp table.
- **Trap:** Rewriting every `IN` as `EXISTS` usually gains nothing, because both get the same plan. Run `EXPLAIN` before changing the query.
