---
title: "How do window functions differ from GROUP BY, and ROW_NUMBER from RANK and DENSE_RANK?"
level: junior
access: pro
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
  wrong:
    - "Swapped: `RANK` is the one that skips after ties (1, 1, 3), while `DENSE_RANK` numbers without gaps (1, 1, 2)."
    - "1, 2, 3 is what `ROW_NUMBER` gives. `RANK` puts both 90s at rank 1."
    - "`RANK` skips after ties: with two rows at rank 1, the next row is rank 3, not 2."
---

## Short answer

`GROUP BY` **collapses many rows into one** per group. A **window function** computes over a set of related rows but **keeps every row**, so you can show details next to totals, ranks and running sums.

```mermaid
flowchart TD
  R["Order rows"] -->|"GROUP BY customer"| G["1 row per customer<br/>details lost"]
  R -->|"OVER PARTITION BY customer"| W["Every row kept<br/>+ total, rank, running sum"]
```


**3 points to say:**

1. `GROUP BY` collapses rows, windows keep them.
2. `RANK` 1,1,3; `DENSE_RANK` 1,1,2.
3. Running totals: write `ROWS` explicitly.

## 1. A query with window functions?

Like a class score sheet: each student still has one row, plus columns for "class average" and "rank in class".

```sql
SELECT id, customer_id, amount,
       SUM(amount)  OVER (PARTITION BY customer_id)                      AS customer_total,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,
       LAG(amount)  OVER (PARTITION BY customer_id ORDER BY created_at)  AS prev_amount
FROM orders;
```

`PARTITION BY` splits groups, `ORDER BY` orders rows within a group, `LAG` reads the previous row.

## 2. How do the three ranking functions differ?

| Function | Scores `[90, 90, 80]` |
|---|---|
| `ROW_NUMBER` | 1, 2, 3 |
| `RANK` | 1, 1, 3 |
| `DENSE_RANK` | 1, 1, 2 |

## 3. Why does a running total look odd?

With `ORDER BY` but no frame, the default is `RANGE`: rows with **the same sort value** are added in one go. Two transactions on the same day both get the whole day's total. Fix: `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` and `ORDER BY day, id`.

## Follow-up questions

- **Filtering on a window result?** Wrap it in a subquery, since windows run after `WHERE`.
- **Growth versus last month?** `LAG` over monthly totals.
- **Trap:** "Window functions can always replace `GROUP BY`." If you need one row per group, `GROUP BY` is cheaper.
