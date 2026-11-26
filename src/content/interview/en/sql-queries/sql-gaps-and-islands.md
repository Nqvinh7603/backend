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

The trick is to build a "group key" that stays constant within a consecutive run: subtract the per-user `ROW_NUMBER()` (ordered by day) from the day. Consecutive days produce the same difference; a gap changes it. Then `GROUP BY user_id, grp` to get each streak's start, end and length.

## Deep dive

```sql
WITH d AS (                       -- one row per user per day
  SELECT DISTINCT user_id, login_at::date AS day FROM login_log
),
g AS (
  SELECT user_id, day,
         day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
  FROM d
)
SELECT user_id, MIN(day) AS start_day, MAX(day) AS end_day, COUNT(*) AS streak
FROM g
GROUP BY user_id, grp
HAVING COUNT(*) >= 3
ORDER BY user_id, start_day;
```

Example: days 1, 2, 3, 5, 6 get row numbers 1..5 → differences 0, 0, 0, 1, 1 → two islands: [1–3] of length 3 and [5–6] of length 2.

Key points:

- **Deduplicate per day first**: three logins on one day bump `ROW_NUMBER` without advancing the date and break the run. Alternatively use `DENSE_RANK` instead of `ROW_NUMBER`.
- **Time zones:** is a "day" in the user's zone or UTC? `(login_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`.
- Alternative: use `LAG(day)` to flag run starts (`day - prev_day > 1`), then `SUM(flag) OVER (...)` as a run id — more general when "consecutive" has complex rules (sessions with a max 30-minute gap).
- MySQL 8: use `DATE_SUB(day, INTERVAL rn DAY)`.

For large logs, maintain streaks incrementally (update `current_streak` on each login) instead of scanning all history.

## Tips & follow-ups

- Walking through a concrete numeric example helps the interviewer follow.
- Variants: sessionize events by gaps > 30 minutes, find periods a device was offline.
- Follow-up: "Current longest streak?" → filter islands with `end_day = current_date`.
- **Common misconception:** forgetting to deduplicate multiple logins per day, which chops every streak into pieces.
