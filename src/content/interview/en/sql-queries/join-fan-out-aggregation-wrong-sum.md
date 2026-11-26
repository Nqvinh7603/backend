---
title: "What is JOIN fan-out that makes SUM/COUNT wrong, and how do you fix it?"
level: mid
access: pro
order: 150
tags: [join, aggregation]
posts: [database-erd-join-group-by, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, sql-join-types-inner-left-self, when-to-denormalize-sql-schema]
---

## Short answer

Fan-out happens when one parent row is joined to two (or more) 1–N child tables at once: each parent row is multiplied m × n times, so `SUM` and `COUNT` over the parent or one child branch are inflated. The standard fix is to aggregate each branch separately in a subquery/CTE and join the already-aggregated results.

## Deep dive

An order has 3 `order_item` rows and 2 `payment` rows. Joining both yields 6 rows:

```sql
-- WRONG: item total doubled, payment total tripled
SELECT o.id, SUM(i.amount), SUM(p.amount)
FROM orders o
JOIN order_item i ON i.order_id = o.id
JOIN payment   p ON p.order_id = o.id
GROUP BY o.id;

-- RIGHT: aggregate each branch first
WITH items AS (SELECT order_id, SUM(amount) s FROM order_item GROUP BY order_id),
     pays  AS (SELECT order_id, SUM(amount) s FROM payment    GROUP BY order_id)
SELECT o.id, COALESCE(i.s,0) AS item_total, COALESCE(p.s,0) AS paid
FROM orders o
LEFT JOIN items i ON i.order_id = o.id
LEFT JOIN pays  p ON p.order_id = o.id;
```

Alternatives:

- **Scalar subqueries / `LATERAL`** per branch: readable and efficient when filtering few orders with an index on `order_id`.
- **`COUNT(DISTINCT child.id)`** fixes counts, but `SUM(DISTINCT amount)` is wrong (merges equal amounts).
- A `SUM` over a parent column (e.g. `orders.shipping_fee`) after joining children must also be aggregated at the parent level first.

How to detect it: compare `COUNT(*)` before and after the join; an unexpected jump in rows means fan-out. Test with data that has several children in *both* branches — test data with one child per branch hides the bug.

## Tips & follow-ups

- Familiar example: count chapters and lessons per course in one query → `COUNT(DISTINCT ch.id)` and `COUNT(l.id)`.
- Senior angle: think in terms of the "grain" (what one row represents) at each step.
- Financial reports wrong due to fan-out are a very real production bug; mention many-to-many test data.
- **Common misconception:** "adding `DISTINCT` to the `SELECT` removes the duplicates" — the aggregates were already wrong before `DISTINCT` ran.
