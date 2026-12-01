---
title: "What is JOIN fan-out that makes SUM/COUNT wrong, and how do you fix it?"
level: mid
access: pro
order: 250
subtopic: joins-subqueries
tags: [join, aggregation]
posts: [database-erd-join-group-by, bai-tap-sql-e-learning]
related: [count-star-vs-count-column, sql-join-types-inner-left-self, when-to-denormalize-sql-schema]
quiz:
  question: "Order 1 has 3 `order_item` rows and 2 `payment` rows. You join the order to both tables, then `SUM(payment.amount)`. How is the result wrong?"
  options:
    - "It is not wrong; `SUM` skips repeated rows on its own"
    - "The payment total is multiplied by 2"
    - "The order is dropped because it joins two child tables"
    - "The payment total is multiplied by 3"
  answer: 3
  why: "The join produces 3 × 2 = 6 rows; each payment appears 3 times (once per item), so the total is tripled. Fix it by aggregating each branch first and then joining; `DISTINCT` cannot fix `SUM`."
---

## Short answer

**Fan-out** (row multiplication) happens when you join a parent row to **two 1–N child tables at once**: each parent row is multiplied m × n times, so `SUM` and `COUNT` come out **inflated**. Fix: **aggregate each branch separately** first, then join.

```mermaid
flowchart TD
  O["1 order"] -->|"JOIN"| I["3 order_item"]
  O -->|"JOIN"| P["2 payment"]
  I --> X["3 × 2 = 6 rows<br/>SUM multiplied"]
  P --> X
```

**3 points to say:**

1. Joining a parent to **two 1–N branches** at once multiplies each parent row **m × n**, so `SUM`/`COUNT` are wrong.
2. Standard fix: **aggregate each branch first** (subquery/CTE), then join the aggregated results.
3. **`COUNT(DISTINCT)` fixes counts, not `SUM`**; test with data that has several children in every branch.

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

## Follow-up questions

- **Count chapters and lessons per course in one query?** `COUNT(DISTINCT ch.id)` for chapters, `COUNT(l.id)` for lessons.
- **What's "grain"?** What one row represents at each step of the query; keeping the grain clear is how you avoid fan-out.
- **Trap:** "Adding `DISTINCT` to `SELECT` removes the duplicates." The totals are already wrong before `DISTINCT` runs.
