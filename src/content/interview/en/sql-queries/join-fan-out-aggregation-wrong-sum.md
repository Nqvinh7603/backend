---
title: "What is JOIN fan-out that makes SUM/COUNT wrong, and how do you fix it?"
level: mid
access: pro
order: 250
subtopic: joins-subqueries
tier: extended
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
  wrong:
    - "`SUM` adds every row the join produces, repeats included. It does not deduplicate."
    - "Each payment repeats once per item, so 3 times. Doubling is what happens to the item total, as each item repeats per payment."
    - "The order has matches in both tables, so it is not dropped. The join yields 3 × 2 = 6 rows."
---

## Short answer

**Fan-out** (row multiplication): joining a parent row to **two child tables at once** repeats it **m × n** times, so `SUM` and `COUNT` come out **wrong**. Fix: **aggregate each branch separately** first, then join.

```mermaid
flowchart TD
  O["1 order"] -->|"JOIN"| I["3 order_item"]
  O -->|"JOIN"| P["2 payment"]
  I --> X["3 × 2 = 6 rows<br/>SUM multiplied"]
  P --> X
```



**3 points to say:**

1. Two child branches at once: m × n rows.
2. Aggregate each branch first, then join.
3. `DISTINCT` doesn't fix `SUM`.

## 1. Where does it go wrong?

Like pairing photos: 3 boys and 2 girls paired up give 6 photos; counting people from the photos gives the wrong number.

```sql
SELECT o.id, SUM(i.amount), SUM(p.amount)
FROM orders o
JOIN order_item i ON i.order_id = o.id   -- 3 rows
JOIN payment   p ON p.order_id = o.id    -- 2 rows → 6 rows
GROUP BY o.id;   -- SUM(i) doubled, SUM(p) tripled
```

## 2. How do you fix it?

```sql
WITH items AS (SELECT order_id, SUM(amount) s FROM order_item GROUP BY order_id),
     pays  AS (SELECT order_id, SUM(amount) s FROM payment GROUP BY order_id)
SELECT o.id, COALESCE(i.s, 0), COALESCE(p.s, 0)
FROM orders o LEFT JOIN items i ON i.order_id = o.id LEFT JOIN pays p ON p.order_id = o.id;
```

Each branch has one row per order before the join.

## 3. How do you spot it?

- Compare row counts **before and after** the join; an unexpected jump means fan-out.
- Test with **several children in both branches**; one child per branch hides the bug.

## Follow-up questions

- **Does `SUM(DISTINCT amount)` fix it?** No; two payments with the same amount merge into one.
- **Count chapters and lessons in one query?** `COUNT(DISTINCT ch.id)` for chapters, `COUNT(l.id)` for lessons.
- **Trap:** "Adding `DISTINCT` to `SELECT` removes the duplicates." The totals were already wrong before `DISTINCT` ran.
