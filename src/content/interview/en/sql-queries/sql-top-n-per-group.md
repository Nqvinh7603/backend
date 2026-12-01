---
title: "How do you get the 3 latest orders of each customer (top-N per group)?"
level: mid
access: free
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
---

## Short answer

The common way: **number rows within each group** with `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC)` and filter `rn <= 3` in the outer query. When **each customer has very many orders**, `LATERAL` with an index on `(customer_id, created_at DESC)` is much faster.

```mermaid
flowchart TD
  Q["Top 3 orders<br/>per customer"] -->|"most customers, few orders"| W["ROW_NUMBER<br/>PARTITION BY customer"]
  W --> F["Filter rn ≤ 3<br/>in outer query"]
  Q -->|"few customers, many orders"| L["LATERAL + index<br/>customer, date desc"]
  L --> R["Read 3 entries<br/>per customer, stop"]
```

**3 points to say:**

1. **`ROW_NUMBER() OVER (PARTITION BY ...)`**, then filter `rn <= N` in the **outer query**.
2. **`LATERAL` + a composite index** for few groups with many rows each: reads only N entries per group.
3. Add a **tiebreaker column** to `ORDER BY`; choose **`ROW_NUMBER` or `RANK`** by how ties should behave.

## 1. How do you write it with a window function?

```sql
SELECT *
FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id
                                     ORDER BY created_at DESC, id DESC) AS rn
      FROM orders o) t
WHERE rn <= 3;
```

You need the wrapping subquery: window functions are computed **after** `WHERE`, so `rn` can't be filtered at the same level.

## 2. How do you write it with `LATERAL`?

```sql
SELECT c.id, o.*
FROM customer c
CROSS JOIN LATERAL (
  SELECT * FROM orders o
  WHERE o.customer_id = c.id
  ORDER BY created_at DESC LIMIT 3) o;   -- one index seek per customer
```

PostgreSQL and MySQL 8.0.14+ both support `LATERAL`.

## 3. Which one do you pick?

| Aspect | Window function | `LATERAL` + index |
|---|---|---|
| Reads | All of `orders` (or the filtered part), sorts, discards most | 3 rows per customer, then stops |
| Good when | Most customers needed, few orders each | A page of 50 customers, or thousands of orders each |
| Index needed | Not required | `(customer_id, created_at DESC)` |

## 4. What's easy to get wrong?

- **Add `id DESC`** as a tiebreaker: two orders with the same `created_at` make the result unstable.
- **Pick the ranking function**: `ROW_NUMBER` gives exactly 3 rows; `RANK`/`DENSE_RANK` may give more on ties.

## Follow-up questions

- **What about N = 1?** PostgreSQL has `DISTINCT ON (customer_id)`.
- **MySQL 5.7 has no window functions?** User variables or a correlated subquery counting newer orders; better to upgrade.
- **Trap:** "`GROUP BY customer_id ORDER BY created_at DESC LIMIT 3`." `LIMIT` applies to the whole result, not per group.
