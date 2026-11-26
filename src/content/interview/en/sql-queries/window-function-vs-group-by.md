---
title: "How do window functions differ from GROUP BY, and ROW_NUMBER from RANK and DENSE_RANK?"
level: junior
access: free
order: 200
tags: [window-function, aggregation]
posts: [cte-de-quy-window-function-va-bang-tam, bai-tap-sql-join-group-by]
related: [sql-top-n-per-group, sql-second-highest-salary, sql-gaps-and-islands]
---

## Short answer

`GROUP BY` collapses many rows into one row per group; a window function computes over a "window" of related rows while *keeping* every row. That lets you show order details next to the customer's total, rankings and running totals. `ROW_NUMBER` numbers consecutively with no ties, `RANK` gives ties and skips (1,1,3), `DENSE_RANK` gives ties without skipping (1,1,2).

## Deep dive

```sql
SELECT id, customer_id, amount,
       SUM(amount)  OVER (PARTITION BY customer_id)                  AS customer_total,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,
       SUM(amount)  OVER (ORDER BY created_at
                          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
       LAG(amount)  OVER (PARTITION BY customer_id ORDER BY created_at)    AS prev_amount
FROM orders;
```

A window has: `PARTITION BY` (grouping), `ORDER BY` (order within the group), and a **frame** (which rows are included).

**Frame trap — a running total with odd numbers:** with an `ORDER BY` and no explicit frame, the default is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. `RANGE` treats rows with the *same* `ORDER BY` value as peers and sums them all. Two transactions on the same day both get the whole day's total instead of increasing step by step. Fix: write `ROWS BETWEEN ...` explicitly and add a tie-breaker (`ORDER BY day, id`).

| Function | `[100, 100, 90]` |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 |
| `RANK` | 1, 1, 3 |
| `DENSE_RANK` | 1, 1, 2 |

Other useful ones: `LAG/LEAD` (compare with previous/next row), `FIRST_VALUE`, `NTILE`, `PERCENT_RANK`.

## Tips & follow-ups

- Window functions run after `WHERE`/`GROUP BY`, so filtering on their result needs a subquery/CTE.
- Follow-up: "Month-over-month growth?" → `LAG` over monthly totals.
- Knowing the default `RANGE` trap is a clear plus.
- **Common misconception:** window functions can always replace `GROUP BY` — if you only need one row per group, `GROUP BY` is cheaper.
