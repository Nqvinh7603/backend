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

`GROUP BY` collapses the rows of a group into one. A window function also computes over a group of rows but keeps each of them, so you can show order details next to a total, a rank or a running sum.

```mermaid
flowchart TD
  R["Order rows"] -->|"GROUP BY customer"| G["1 row per customer<br/>details lost"]
  R -->|"OVER PARTITION BY customer"| W["Every row kept<br/>+ total, rank, running sum"]
```

**3 points to say:**

1. `GROUP BY` collapses rows, windows keep them.
2. `RANK` 1,1,3; `DENSE_RANK` 1,1,2.
3. Running totals: write `ROWS` explicitly.

## 1. A window function adds computed columns to each order

Customer 7 has two orders, the first for 300 and the next for 200. `GROUP BY customer_id` returns one row with a total of 500. This query still returns two rows:

```sql
SELECT id, customer_id, amount,
       SUM(amount)  OVER (PARTITION BY customer_id)                      AS customer_total,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,
       LAG(amount)  OVER (PARTITION BY customer_id ORDER BY created_at)  AS prev_amount
FROM orders;
```

Both rows show a `customer_total` of 500. The 300 order gets `rn` 1 and the 200 order gets `rn` 2. `LAG` reads the previous order in time, so the 200 order gets 300 and the first order gets `NULL`.

## 2. `ROW_NUMBER`, `RANK` and `DENSE_RANK` treat ties differently

For scores 90, 90, 80, `ROW_NUMBER` gives 1, 2, 3 even though two people are tied. `RANK` gives 1, 1, 3, skipping second place. `DENSE_RANK` gives 1, 1, 2 and skips nothing.

Use `ROW_NUMBER` when you need exactly one row per group. For the second-highest salary use `DENSE_RANK`, since `RANK` may have no rank 2.

## 3. Running totals need an explicit `ROWS` frame

Take two transactions of 100 and 200 on the same day. `SUM(amount) OVER (ORDER BY day)` shows 300 on both rows, because the default frame is `RANGE`, which adds all rows with the same sort value at once. To get 100 and then 300, write `ORDER BY day, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`.

## Follow-up questions

- **How do you filter on a window result?** Wrap the query in a subquery and filter outside, since window functions run after `WHERE`.
- **How do you get growth versus last month?** Sum by month first, then use `LAG` over those totals.
- **Trap:** Using `SUM() OVER` and then `DISTINCT` to get back to one row per customer is wasted work. `GROUP BY` gives the same result for less.
