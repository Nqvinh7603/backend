---
title: "How do you get the 3 latest orders of each customer (top-N per group)?"
level: mid
access: pro
order: 340
subtopic: window-cte-classics
tags: [sql-interview, window-function, lateral]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [window-function-vs-group-by, sql-second-highest-salary, composite-index-leftmost-prefix]
quiz:
  question: "You get each customer's 3 latest orders with `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC) AS rn`. Where do you filter `rn <= 3`?"
  options:
    - "Directly in the `WHERE` of the same SELECT"
    - "In `HAVING`, because `ROW_NUMBER` is an aggregate"
    - "With `GROUP BY customer_id` plus `LIMIT 3`"
    - "In an outer query wrapped around the one with `ROW_NUMBER`"
  answer: 3
  why: "Window functions are computed at the SELECT step, after `WHERE` and `HAVING`, so wrap the query in a subquery or CTE and filter `rn <= 3` outside. `ROW_NUMBER` is not an aggregate, and `LIMIT` applies to the whole result, not per group."
  wrong:
    - "`WHERE` runs before window functions are computed, so `rn` does not exist yet and the query errors."
    - "`ROW_NUMBER` is a window function, not an aggregate. `HAVING` also runs before it is computed."
    - "`GROUP BY` collapses each customer to one row, and `LIMIT 3` cuts the whole result to 3 rows, not 3 per customer."
---

## Short answer

**Number rows within each group** with `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC)`, then filter `rn <= 3` in an **outer query**. When each customer has very many orders, use `LATERAL` with an index.

```mermaid
flowchart TD
  Q["Top 3 orders<br/>per customer"] -->|"most customers, few orders"| W["ROW_NUMBER<br/>PARTITION BY customer"]
  W --> F["Filter rn ≤ 3<br/>in outer query"]
  Q -->|"few customers, many orders"| L["LATERAL + index<br/>customer, date desc"]
  L --> R["Read 3 entries<br/>per customer, stop"]
```


**3 points to say:**

1. `ROW_NUMBER`, filter in the outer query.
2. Many rows per group: `LATERAL` + index.
3. Add `id` to `ORDER BY`.

## 1. How do you write it with a window function?

Like picking the top 3 students in each class: rank within each class first, then take ranks 1–3.

```sql
SELECT *
FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id
                                     ORDER BY created_at DESC, id DESC) AS rn
      FROM orders o) t
WHERE rn <= 3;
```

It must be wrapped: window functions run **after** `WHERE`, so you can't filter `rn` at the same level.

## 2. How do you write it with `LATERAL`?

```sql
SELECT c.id, o.*
FROM customer c
CROSS JOIN LATERAL (
  SELECT * FROM orders o WHERE o.customer_id = c.id
  ORDER BY created_at DESC LIMIT 3) o;   -- one index seek per customer
```

It needs an index on `(customer_id, created_at DESC)`. This reads only 3 rows per customer, while the window function reads and sorts the whole table.

## Follow-up questions

- **What if N = 1?** PostgreSQL has `DISTINCT ON (customer_id)`.
- **`ROW_NUMBER` or `RANK`?** `ROW_NUMBER` gives exactly 3 rows; `RANK` may give more on ties.
- **Trap:** "`GROUP BY customer_id ... LIMIT 3`." `LIMIT` applies to the whole result, not per group.
