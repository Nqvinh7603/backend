---
title: "Does it matter whether a condition goes in ON or WHERE, and why does a WHERE filter break a LEFT JOIN?"
level: mid
access: free
order: 240
subtopic: joins-subqueries
tags: [join, outer-join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, join-algorithm-va-partition]
related: [sql-join-types-inner-left-self, count-star-vs-count-column, sql-null-pitfalls-not-in-avg]
---

## Short answer

With `INNER JOIN` the result is **the same**. With `LEFT JOIN` it is **very different**: a condition in `ON` only picks which right rows get matched, and the left row **is kept**; a condition in `WHERE` runs **after** the join and drops rows whose right side is NULL.

| Join + where the right-table condition goes | Unmatched left row |
|---|---|
| `INNER JOIN`, in `ON` or `WHERE` | Dropped (same either way) |
| `LEFT JOIN`, in `ON` | Kept, right columns = NULL |
| `LEFT JOIN`, in `WHERE` | Dropped: becomes an `INNER JOIN` |

**3 points to say:**

1. `INNER JOIN`: **`ON` or `WHERE` gives the same result**.
2. `LEFT JOIN`: filtering the right table in **`WHERE`** runs after the join, drops the NULL rows and **turns it into an inner join**.
3. Rule: **right-table conditions → `ON`**, **left-table conditions → `WHERE`**; count with `COUNT(o.id)` so customers with 0 orders show 0.

## 1. Wrong and right versions?

Requirement: every customer with their number of paid orders, **including those with 0**.

```sql
-- WRONG: customers without a PAID order disappear
SELECT c.id, COUNT(o.id) FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID'
GROUP BY c.id;

-- RIGHT: the right table's condition goes in ON
SELECT c.id, COUNT(o.id) FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'
GROUP BY c.id;
```

## 2. Why does `WHERE` drop rows?

A customer with no PAID order has `o.status IS NULL`. `NULL = 'PAID'` is **UNKNOWN**, so `WHERE` drops the row. PostgreSQL and MySQL even notice this and **turn the join into an inner join**: the plan shows `Hash Join` instead of `Hash Left Join`.

## 3. What's the rule to remember?

- Conditions on the **left table** → `WHERE` (filter the base set).
- Conditions on the **right table** of an outer join → `ON` (filter what gets matched).
- **Deliberate exception**: `WHERE right.id IS NULL` for an anti-join.
- With `INNER JOIN`: convention is `ON` for join conditions and `WHERE` for filters, purely for readability.

## Follow-up questions

- **What about `FULL OUTER JOIN`?** A `WHERE` condition can turn it into LEFT, RIGHT or INNER depending on which side it filters.
- **Why does `COUNT(*)` give 1 instead of 0?** The customer row survives the `LEFT JOIN`; count a right-table column.
- **Trap:** "ON and WHERE are always equivalent, the optimizer handles it." Only true for INNER JOIN.
