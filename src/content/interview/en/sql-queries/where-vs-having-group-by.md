---
title: "How does WHERE differ from HAVING?"
level: junior
access: free
order: 140
subtopic: sql-basics
tags: [group-by, aggregation, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [sql-logical-query-processing-order, count-star-vs-count-column, window-function-vs-group-by]
---

## Short answer

`WHERE` filters **each row before** grouping, so it **can't use aggregates**. `HAVING` filters **each group after** `GROUP BY`, so conditions on `COUNT`, `SUM`, `AVG` go there. A condition that doesn't depend on an aggregate should **always go in `WHERE`** to cut data early.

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

## Summary

- `WHERE` filters rows, before grouping; no aggregates.
- `HAVING` filters groups, after grouping; aggregates allowed.
- Put plain conditions in `WHERE` to use indexes and filter early.
- `SELECT` columns must be grouped or aggregated.

## Follow-up questions

- **Can you have `HAVING` without `GROUP BY`?** Yes, the whole table is one group.
- **How do you filter a date range and still use the index?** `>=` and `<` on the column itself, no function around it.
- **Trap:** "`HAVING` is just `WHERE` written after `GROUP BY`." They run at different stages on different things.
