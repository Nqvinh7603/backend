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

`WHERE` filters **each row before** grouping, so it **can't use aggregates**. `HAVING` filters **each group after** `GROUP BY`, so conditions on `COUNT`, `SUM`, `AVG` go there.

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
3. `SELECT` columns must be in `GROUP BY`.

## 1. An example using both?

Like a class competition: throw out late submissions first (`WHERE`), then praise only classes with more than 10 passing papers (`HAVING`).

```sql
SELECT customer_id, COUNT(*) AS orders
FROM orders
WHERE created_at >= '2026-01-01'   -- condition on rows
GROUP BY customer_id
HAVING COUNT(*) > 5;               -- condition on groups
```

## 2. Why not put everything in `HAVING`?

- `WHERE` can use indexes and drops rows **before** grouping; `HAVING` groups everything and then throws some away.
- `WHERE COUNT(*) > 5` fails, because no groups exist yet when `WHERE` runs.

## 3. What's the `GROUP BY` rule?

Every column in `SELECT` must be **in `GROUP BY` or inside an aggregate**. PostgreSQL and MySQL reject violations by default; MySQL with `ONLY_FULL_GROUP_BY` off returns an arbitrary value from the group, a hard-to-see bug.

## Follow-up questions

- **`HAVING` without `GROUP BY`?** Allowed; the whole table is one group.
- **Aliases in `HAVING`?** Not in PostgreSQL (`HAVING` runs before `SELECT`), yes in MySQL; repeating the expression works everywhere.
- **Trap:** "`HAVING` is just `WHERE` written after `GROUP BY`." They run at different steps, on rows versus groups.
