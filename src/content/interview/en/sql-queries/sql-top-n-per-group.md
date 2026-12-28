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

Use `ROW_NUMBER()` to number each customer's orders, newest first, then filter `rn <= 3` in an outer query. If you only need a few customers and each has very many orders, use `LATERAL` with an index.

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

## 1. `ROW_NUMBER` numbers each customer's orders, the outer query filters

Put `WHERE rn <= 3` at the same level as `ROW_NUMBER()` and PostgreSQL says column `rn` does not exist. `WHERE` runs before window functions are computed, so there are no row numbers to filter on yet. That is why the numbering query goes inside a subquery or CTE:

```sql
SELECT *
FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id
                                     ORDER BY created_at DESC, id DESC) AS rn
      FROM orders o) t
WHERE rn <= 3;
```

`PARTITION BY` restarts the count at 1 for each customer. With `id DESC` added, two orders sharing a `created_at` still have a fixed order, so a rerun returns the same rows.

## 2. `LATERAL` with an index reads only 3 orders per customer

The query above reads the whole `orders` table, even if a customer has tens of thousands of orders and we want 3. `LATERAL` runs the subquery once per customer and stops when `LIMIT` is reached:

```sql
SELECT c.id, o.*
FROM customer c
CROSS JOIN LATERAL (
  SELECT * FROM orders o WHERE o.customer_id = c.id
  ORDER BY created_at DESC, id DESC LIMIT 3) o;   -- one index seek per customer
```

It needs an index on `(customer_id, created_at DESC, id DESC)`. Without one, every customer triggers another table scan, which is far slower than the window function. Pick `ROW_NUMBER` when a report covers most customers, and `LATERAL` when there are few customers or each has a very long order history.

## Follow-up questions

- **What if you only need the latest order?** PostgreSQL has `DISTINCT ON (customer_id)`, used with `ORDER BY customer_id, created_at DESC`.
- **`ROW_NUMBER` or `RANK`?** `ROW_NUMBER` gives at most 3 rows per customer; `RANK` may give more on ties.
- **Trap:** `GROUP BY customer_id` with `LIMIT 3` returns just 3 customers, because `LIMIT` cuts the whole result.
