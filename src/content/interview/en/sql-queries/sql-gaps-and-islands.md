---
title: "How do you find each user's streaks of consecutive login days (gaps and islands)?"
level: senior
access: pro
order: 230
tags: [sql-interview, window-function]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [window-function-vs-group-by, sql-top-n-per-group]
---

## Short answer

The trick is to create a **group key that stays constant** within a consecutive run: **day minus `ROW_NUMBER()`** in date order per user. Consecutive days give **the same difference**; a gap changes it. Then `GROUP BY user_id, grp` to get the first day, last day and length of each run.

## 1. How does the subtraction trick work?

| Day | `ROW_NUMBER` | Day − row number |
|---|---|---|
| 1 | 1 | 0 |
| 2 | 2 | 0 |
| 3 | 3 | 0 |
| 5 | 4 | 1 |
| 6 | 5 | 1 |

Two "islands": [1–3] of length 3 and [5–6] of length 2.

## 2. What does the SQL look like?

```sql
WITH d AS (SELECT DISTINCT user_id, login_at::date AS day FROM login_log),
g AS (
  SELECT user_id, day,
         day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM d
)
SELECT user_id, MIN(day) AS start_day, MAX(day) AS end_day, COUNT(*) AS streak
FROM g GROUP BY user_id, grp
HAVING COUNT(*) >= 3
ORDER BY user_id, start_day;
```

MySQL 8: use `DATE_SUB(day, INTERVAL rn DAY)`.

## 3. Where does it go wrong?

- **`DISTINCT` by day first**: three logins in one day bump `ROW_NUMBER` without bumping the day, chopping runs into pieces. Or use `DENSE_RANK`.
- **Time zones**: "day" in the user's time or UTC? `(login_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`.

## 4. What if "consecutive" has more complex rules?

Use **`LAG`** to flag where a run starts, then a **running sum** as the run id:

```sql
CASE WHEN day - LAG(day) OVER w > 1 THEN 1 ELSE 0 END AS flag   -- 1 = new run
SUM(flag) OVER w                                                -- run id
```

This is more general, e.g. grouping sessions by gaps longer than 30 minutes.

## Summary

- Day − `ROW_NUMBER()` is constant within a consecutive run.
- `GROUP BY` that difference to get start, end, length.
- Deduplicate by day first; mind time zones.
- Complex rules: `LAG` + flag + running `SUM`.

## Follow-up questions

- **A user's current streak?** Filter islands with `end_day = current_date`.
- **What about very large logs?** Maintain the streak incrementally (update `current_streak` on each login) instead of scanning history.
- **Trap:** Forgetting to deduplicate several logins per day, which chops every streak apart.
