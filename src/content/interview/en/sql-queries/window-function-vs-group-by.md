---
title: "How do window functions differ from GROUP BY, and ROW_NUMBER from RANK and DENSE_RANK?"
level: junior
access: free
order: 310
subtopic: window-cte-classics
tags: [window-function, aggregation]
posts: [cte-de-quy-window-function-va-bang-tam, bai-tap-sql-join-group-by]
related: [sql-top-n-per-group, sql-second-highest-salary]
quiz:
  question: "Scores: 90, 90, 80 (sorted descending). What do `RANK()` and `DENSE_RANK()` give?"
  options:
    - "`RANK`: 1, 1, 3; `DENSE_RANK`: 1, 1, 2"
    - "`RANK`: 1, 1, 2; `DENSE_RANK`: 1, 1, 3"
    - "`RANK`: 1, 2, 3; `DENSE_RANK`: 1, 1, 2"
    - "Both give 1, 1, 2"
  answer: 0
  why: "`RANK` gives ties the same number and then skips (1, 1, 3); `DENSE_RANK` does not skip (1, 1, 2). The sequence 1, 2, 3 regardless of ties is `ROW_NUMBER`."
---

## Short answer

`GROUP BY` **collapses many rows into one** per group. A **window function** computes over a "window" of related rows but **keeps every row**, so you can show order details next to the customer's total, rankings and running totals.

```mermaid
flowchart TD
  R["Order rows"] -->|"GROUP BY customer"| G["1 row per customer<br/>details lost"]
  R -->|"OVER PARTITION BY customer"| W["Every row kept<br/>+ total, rank, running sum"]
```

**3 points to say:**

1. **`GROUP BY` collapses rows**; a **window function keeps them**.
2. Window = **`PARTITION BY` + `ORDER BY` + frame**; `ROW_NUMBER` 1,2,3; `RANK` 1,1,3; `DENSE_RANK` 1,1,2.
3. Running totals look odd because the default frame is `RANGE`: spell out **`ROWS`** and add a **tiebreaker column**.

## 1. One query using several window functions?

```sql
SELECT id, customer_id, amount,
       SUM(amount)  OVER (PARTITION BY customer_id)                      AS customer_total,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,
       SUM(amount)  OVER (ORDER BY created_at, id
                          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
       LAG(amount)  OVER (PARTITION BY customer_id ORDER BY created_at)    AS prev_amount
FROM orders;
```

A window has:

- **`PARTITION BY`**: splits into groups.
- **`ORDER BY`**: order within the group.
- **Frame**: which rows are included.

## 2. How do the three ranking functions differ?

| Function | `[100, 100, 90]` |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 |
| `RANK` | 1, 1, 3 |
| `DENSE_RANK` | 1, 1, 2 |

## 3. Why does a running total come out strange?

With `ORDER BY` but **no explicit frame**, the default is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. `RANGE` treats rows with **the same `ORDER BY` value** as peers and adds them all.

Two transactions on the same day **both get the whole day's total** instead of increasing. Fix: write **`ROWS BETWEEN ...`** explicitly and add a tiebreaker (`ORDER BY day, id`).

## 4. Which other functions are common?

- **`LAG` / `LEAD`**: compare with the previous/next row.
- **`FIRST_VALUE`**, **`NTILE`**, **`PERCENT_RANK`**.

## Follow-up questions

- **Filter on a window function's result?** Wrap it in a subquery/CTE, since windows run after `WHERE`/`GROUP BY`.
- **Growth versus last month?** `LAG` over monthly totals.
- **Trap:** "Window functions can always replace `GROUP BY`." If you need one row per group, `GROUP BY` is cheaper.
