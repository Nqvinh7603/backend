---
title: "What is JOIN fan-out that makes SUM/COUNT wrong, and how do you fix it?"
level: mid
access: pro
order: 260
subtopic: joins-subqueries
tags: [join, aggregation]
posts: [database-erd-join-group-by, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, sql-join-types-inner-left-self, when-to-denormalize-sql-schema]
---

## Short answer

**Fan-out** happens when you join a parent row to **two 1–N child tables at once**: each parent row is multiplied m × n times, so `SUM` and `COUNT` come out **multiplied**. The standard fix: **aggregate each branch separately** in a subquery/CTE, then join the aggregated results.

## 1. Where does it go wrong?

An order has 3 `order_item` rows and 2 `payment` rows. Joining both gives **6 rows**:

```sql
SELECT o.id, SUM(i.amount), SUM(p.amount)
FROM orders o
JOIN order_item i ON i.order_id = o.id
JOIN payment   p ON p.order_id = o.id
GROUP BY o.id;
-- SUM(i.amount) doubled, SUM(p.amount) tripled
```

## 2. How do you fix it?

```sql
WITH items AS (SELECT order_id, SUM(amount) s FROM order_item GROUP BY order_id),
     pays  AS (SELECT order_id, SUM(amount) s FROM payment    GROUP BY order_id)
SELECT o.id, COALESCE(i.s, 0) AS item_total, COALESCE(p.s, 0) AS paid
FROM orders o
LEFT JOIN items i ON i.order_id = o.id
LEFT JOIN pays  p ON p.order_id = o.id;
```

Each branch is down to **one row per order** before the join.

## 3. Are there other ways?

| Approach | When |
|---|---|
| Scalar subquery / `LATERAL` per branch | Few orders filtered and an index on `order_id` |
| `COUNT(DISTINCT child.id)` | Fixes **counts** only |
| `SUM(DISTINCT amount)` | **Wrong**: merges equal amounts |

The parent's own columns (e.g. `orders.shipping_fee`) are also multiplied after joining children; compute them at the parent level.

## 4. How do you detect fan-out?

- Compare `COUNT(*)` **before and after** the join; an unexpected jump means fan-out.
- Test with data that has **several children in both branches**; one child per branch hides the bug.

## Summary

- Parent joined to two 1–N branches: rows multiply m × n.
- Aggregate each branch first, then join.
- `COUNT(DISTINCT)` fixes counts, not `SUM`.
- Test with multiple children in every branch.

## Follow-up questions

- **Count chapters and lessons per course in one query?** `COUNT(DISTINCT ch.id)` for chapters, `COUNT(l.id)` for lessons.
- **What's "grain"?** What one row represents at each step of the query; keeping the grain clear is how you avoid fan-out.
- **Trap:** "Adding `DISTINCT` to `SELECT` removes the duplicates." The totals are already wrong before `DISTINCT` runs.
