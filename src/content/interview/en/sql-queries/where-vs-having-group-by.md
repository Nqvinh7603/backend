---
title: "How does WHERE differ from HAVING?"
level: junior
access: free
order: 110
tags: [group-by, aggregation, sql-basics]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, database-bai-tap-thu-vien]
related: [sql-logical-query-processing-order, count-star-vs-count-column, window-function-vs-group-by]
---

## Short answer

`WHERE` filters individual rows *before* grouping, so it can't use aggregate functions. `HAVING` filters groups *after* `GROUP BY`, so conditions on `COUNT`, `SUM`, `AVG` go there. Conditions that don't depend on an aggregate belong in `WHERE`, to shrink the data early.

## Deep dive

Example: "which genres were reserved more than 10 times in 2024, Vietnamese-language books only":

```sql
SELECT b.genre, COUNT(*) AS reservations
FROM reservation r
JOIN book b ON b.id = r.book_id
WHERE b.language = 'vi'                       -- row condition
  AND r.created_at >= '2024-01-01'
  AND r.created_at <  '2025-01-01'
GROUP BY b.genre
HAVING COUNT(*) > 10;                         -- group condition
```

Why not put everything in `HAVING`? Semantically, `HAVING b.language = 'vi'` isn't even valid unless `language` is in the `GROUP BY`. Performance-wise, `WHERE` can use indexes and drops rows before grouping; filtering in `HAVING` means grouping everything and then throwing groups away. (PostgreSQL can push conditions on grouped columns down, but don't rely on it.)

`GROUP BY` rule: every `SELECT` column must be in the `GROUP BY` or inside an aggregate. Old MySQL (with `ONLY_FULL_GROUP_BY` off) allowed violations and returned an arbitrary value from the group — a subtle bug source. PostgreSQL allows columns functionally dependent on a grouped PK.

## Tips & follow-ups

- Follow-up: "Can you use `HAVING` without `GROUP BY`?" → yes, the whole table is one group.
- Mentioning `ONLY_FULL_GROUP_BY` shows real MySQL experience.
- Filter time ranges with `>=` and `<` rather than functions on the column so indexes apply.
- **Common misconception:** `HAVING` is just `WHERE` written after `GROUP BY` — they run at different stages on different things.
