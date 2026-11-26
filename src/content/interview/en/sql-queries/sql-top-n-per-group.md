---
title: "How do you get the 3 latest orders of each customer (top-N per group)?"
level: mid
access: free
order: 180
tags: [sql-interview, window-function, lateral]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [window-function-vs-group-by, sql-second-highest-salary, composite-index-leftmost-prefix]
---

## Short answer

The common way: number rows within each group with `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC)` and filter `rn <= 3` in an outer query. When there are few customers but each has many orders, a `LATERAL` join (PostgreSQL) with an index on `(customer_id, created_at DESC)` is much faster because it reads only 3 entries per customer.

## Deep dive

```sql
-- Option 1: window function (PostgreSQL, MySQL 8+)
SELECT *
FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY customer_id
                                     ORDER BY created_at DESC, id DESC) AS rn
      FROM orders o) t
WHERE rn <= 3;

-- Option 2: LATERAL, top-N per group via the index
SELECT c.id, o.*
FROM customer c
CROSS JOIN LATERAL (
  SELECT * FROM orders o
  WHERE o.customer_id = c.id
  ORDER BY created_at DESC LIMIT 3) o;
```

**Which to choose:**

- The window function reads the *whole* `orders` table (or the filtered part), sorts/partitions, then throws most of it away. Good when you need most customers and each has few orders.
- `LATERAL` + index `(customer_id, created_at DESC)` runs a nested loop: one index seek per customer, read 3 rows, stop. Good when a page shows 50 customers or each customer has thousands of orders. MySQL 8.0.14+ supports `LATERAL` too.

**Easy mistakes:**

- Add `id DESC` to `ORDER BY` as a tie-breaker; two orders with the same `created_at` otherwise give unstable results.
- `ROW_NUMBER` returns exactly 3 rows; `RANK`/`DENSE_RANK` may return more on ties — choose per requirement.
- You can't filter `rn` in the same level's `WHERE` because window functions are computed after `WHERE`.

## Tips & follow-ups

- Offering both approaches and when to use each is a mid/senior signal.
- PostgreSQL's `DISTINCT ON (customer_id)` handles N = 1.
- Follow-up: "What about MySQL 5.7?" → user variables or a correlated subquery counting newer orders; better to upgrade.
- **Common misconception:** `GROUP BY customer_id ORDER BY created_at DESC LIMIT 3` — `LIMIT` applies to the whole result, not per group.
