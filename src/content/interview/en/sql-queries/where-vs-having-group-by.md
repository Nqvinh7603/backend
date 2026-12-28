---
title: "How does WHERE differ from HAVING?"
level: junior
access: pro
order: 140
subtopic: sql-basics
tags: [group-by, aggregation, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [sql-logical-query-processing-order, count-star-vs-count-column, window-function-vs-group-by]
quiz:
  question: "Find customers with more than 5 orders in `orders`. Which query is correct?"
  options:
    - "`... WHERE COUNT(*) > 5 GROUP BY customer_id`"
    - "`... GROUP BY customer_id HAVING COUNT(*) > 5`"
    - "`... GROUP BY customer_id WHERE COUNT(*) > 5`"
    - "`... WHERE customer_id > 5 GROUP BY customer_id`"
  answer: 1
  why: "`WHERE` filters individual rows before grouping, so it cannot use aggregates; a condition on `COUNT` belongs in `HAVING`, after `GROUP BY`."
  wrong:
    - "`WHERE` filters rows before grouping, when no `COUNT` exists yet, so the database raises an error."
    - "Syntax error: `WHERE` must come before `GROUP BY`, and wherever it sits it cannot take an aggregate."
    - "This runs, but it filters on `customer_id` values above 5, which has nothing to do with the number of orders."
---

## Short answer

`WHERE` filters individual rows before grouping, so it can't use aggregates. `HAVING` filters whole groups after `GROUP BY`, so conditions on `COUNT`, `SUM` or `AVG` go there.

```mermaid
flowchart TD
  T["Table"] --> W["WHERE: filter rows<br/>no aggregates"]
  W --> G["GROUP BY: form groups"]
  G --> H["HAVING: filter groups<br/>COUNT, SUM, AVG"]
  H --> S["SELECT"]
```

**3 points to say:**

1. `WHERE` filters rows before grouping.
2. `HAVING` filters groups after grouping.
3. Columns outside an aggregate must be in `GROUP BY`.

## 1. `WHERE` filters orders, `HAVING` filters customers

The sales team wants every customer with more than 5 orders since the start of 2026. The date belongs to each order, while "more than 5 orders" is only known after counting.

```sql
SELECT customer_id, COUNT(*) AS orders
FROM orders
WHERE created_at >= '2026-01-01'   -- condition on rows
GROUP BY customer_id
HAVING COUNT(*) > 5;               -- condition on groups
```

Write `WHERE COUNT(*) > 5` instead and the database raises an error, because no groups exist to count when `WHERE` runs.

## 2. Row conditions belong in `WHERE`, where they can use an index

To leave one customer out of the report, `HAVING customer_id <> 7` does give the right result. In processing order, though, customer 7's orders are grouped and counted first and thrown away afterwards. In `WHERE` those rows are dropped at the start, and conditions such as a date range can use an index. Keep `HAVING` for conditions that need an aggregate.

## 3. Columns outside an aggregate must be in `GROUP BY`

Add `status` to the `SELECT` above and the query is rejected: one customer has many orders with different statuses, and the database can't tell which value to return. PostgreSQL and MySQL both reject this by default. With `ONLY_FULL_GROUP_BY` turned off, MySQL returns an arbitrary value from the group, which is hard to notice because the query still runs.

## Follow-up questions

- **Can you use `HAVING` without `GROUP BY`?** Yes, the whole table is then one group.
- **Can `HAVING` use an alias?** MySQL allows it, PostgreSQL doesn't. Repeating the `COUNT(*)` expression works in both.
- **Trap:** Moving the date condition from `WHERE` to `HAVING created_at >= …` fails, because after grouping a customer no longer has a single `created_at`.
