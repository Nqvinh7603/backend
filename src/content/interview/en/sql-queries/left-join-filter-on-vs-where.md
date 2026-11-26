---
title: "Does it matter whether a condition goes in ON or WHERE, and why does a WHERE filter break a LEFT JOIN?"
level: mid
access: free
order: 120
tags: [join, outer-join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, join-algorithm-va-partition]
related: [sql-join-types-inner-left-self, count-star-vs-count-column, sql-null-pitfalls-not-in-avg]
---

## Short answer

For `INNER JOIN` the result is the same. For `LEFT JOIN` it's very different: a condition in `ON` decides which right rows get attached while every left row is kept; a condition in `WHERE` runs after the join and also removes rows whose right side is NULL, so the `LEFT JOIN` effectively becomes an `INNER JOIN`.

## Deep dive

Requirement: "every customer with their number of paid orders, including those with zero".

```sql
-- WRONG: customers without a PAID order disappear
SELECT c.id, COUNT(o.id)
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID'
GROUP BY c.id;

-- RIGHT: the right table's condition goes in ON
SELECT c.id, COUNT(o.id)
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
GROUP BY c.id;
```

In the wrong version a customer with no PAID order has `o.status IS NULL`; `NULL = 'PAID'` is UNKNOWN, so `WHERE` drops the row. PostgreSQL and MySQL optimizers even detect this and turn the join into an inner join (visible in `EXPLAIN`).

Rules of thumb:

- Conditions on the **left table** → `WHERE` (filter the base set).
- Conditions on the **right table** of an outer join → `ON` (filter what gets attached).
- Intentional exception: `WHERE right.id IS NULL` for an anti-join.

For `INNER JOIN`, `ON` vs `WHERE` is about readability; the common convention is `ON` for join conditions and `WHERE` for filters.

## Tips & follow-ups

- Pair it with `COUNT(o.id)` instead of `COUNT(*)` so zero-order customers show 0, not 1.
- Follow-up: "What about `FULL OUTER JOIN`?" → a `WHERE` condition can degrade it to LEFT/RIGHT/INNER depending on the side.
- Seeing `Hash Join` instead of `Hash Left Join` in `EXPLAIN` signals the join was converted to inner.
- **Common misconception:** "ON and WHERE are always equivalent, the optimizer handles it" — true only for INNER JOIN.
