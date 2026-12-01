---
title: "How does WHERE differ from HAVING?"
level: junior
access: free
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
---

## Short answer

`WHERE` filters **individual rows before** grouping, so it **cannot use aggregate functions**. `HAVING` filters **groups after** `GROUP BY`, so conditions on `COUNT`, `SUM`, `AVG` go there.

```mermaid
flowchart TD
  T["Table"] --> W["WHERE: filter rows<br/>no aggregates"]
  W --> G["GROUP BY: form groups"]
  G --> H["HAVING: filter groups<br/>COUNT, SUM, AVG"]
  H --> S["SELECT"]
```

**3 points to say:**

1. **`WHERE` filters rows before grouping** and cannot use aggregates.
2. **`HAVING` filters groups after `GROUP BY`**; put plain conditions in `WHERE` to **use indexes and filter early**.
3. Every `SELECT` column must be **in `GROUP BY` or aggregated**.

## 1. An example using both?

"Which book genres were reserved more than 10 times in 2024, counting only Vietnamese books":

```sql
SELECT b.genre, COUNT(*) AS reservations
FROM reservation r JOIN book b ON b.id = r.book_id
WHERE b.language = 'vi'                    -- row condition
  AND r.created_at >= '2024-01-01'
  AND r.created_at <  '2025-01-01'
GROUP BY b.genre
HAVING COUNT(*) > 10;                      -- group condition
```

## 2. Why not put everything in `HAVING`?

- **Meaning**: `HAVING b.language = 'vi'` isn't valid if `language` isn't in the `GROUP BY`.
- **Performance**: `WHERE` can use indexes and drops rows **before** grouping; `HAVING` groups everything and then throws some away.
- PostgreSQL may push conditions on grouping columns down itself, but don't rely on it.

## 3. What's the `GROUP BY` rule?

Every column in `SELECT` must be **in the `GROUP BY` or inside an aggregate**.

| Database | On violation |
|---|---|
| MySQL with `ONLY_FULL_GROUP_BY` off | Runs and returns an arbitrary value from the group (a hidden bug) |
| MySQL 5.7+ default, PostgreSQL | Error |
| PostgreSQL | Allows columns functionally dependent on a grouped PK |

## 4. What happens when you get it wrong?

```sql
SELECT user_id, SUM(total) FROM orders
WHERE SUM(total) > 1000            -- ERROR: aggregates aren't allowed in WHERE
GROUP BY user_id;

SELECT user_id, SUM(total) AS spent FROM orders
GROUP BY user_id HAVING SUM(total) > 1000;   -- correct; HAVING spent > 1000 only runs on MySQL
```

PostgreSQL doesn't allow `SELECT` aliases in `HAVING` (because `HAVING` runs before `SELECT`); MySQL allows it as an extension. Repeating the expression works everywhere.

## Follow-up questions

- **Can you have `HAVING` without `GROUP BY`?** Yes, the whole table is one group.
- **How do you filter a date range and still use the index?** `>=` and `<` on the column itself, no function around it.
- **Trap:** "`HAVING` is just `WHERE` written after `GROUP BY`." They run at different stages on different things.
