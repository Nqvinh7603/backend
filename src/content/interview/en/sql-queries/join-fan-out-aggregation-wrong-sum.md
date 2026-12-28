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

Joining a parent row to two child tables at once produces m × n rows, so `SUM` and `COUNT` add the same values repeatedly. Reduce each child table to one row per parent, then join.

```mermaid
flowchart TD
  O["1 order"] -->|"JOIN"| I["3 order_item"]
  O -->|"JOIN"| P["2 payment"]
  I --> X["3 × 2 = 6 rows<br/>SUM multiplied"]
  P --> X
```

**3 points to say:**

1. Two child branches give m × n rows.
2. Aggregate each branch first, join after.
3. `DISTINCT` doesn't fix `SUM`.

## 1. The order collected 600,000 but `SUM` says 1,800,000

The customer paid order 1 in two parts, 400,000 and 200,000. The order has 3 `order_item` rows. The query below pairs every item with every payment, so each payment shows up three times:

```sql
SELECT o.id, SUM(i.amount), SUM(p.amount)
FROM orders o
JOIN order_item i ON i.order_id = o.id   -- 3 rows
JOIN payment   p ON p.order_id = o.id    -- 2 rows → 6 rows
GROUP BY o.id;   -- SUM(i) doubled, SUM(p) tripled
```

The query raises no error, and `GROUP BY` folds everything back into one row, so the result doesn't look suspicious.

## 2. Aggregate each child table in a CTE, then join

```sql
WITH items AS (SELECT order_id, SUM(amount) s FROM order_item GROUP BY order_id),
     pays  AS (SELECT order_id, SUM(amount) s FROM payment GROUP BY order_id)
SELECT o.id, COALESCE(i.s, 0), COALESCE(p.s, 0)
FROM orders o LEFT JOIN items i ON i.order_id = o.id LEFT JOIN pays p ON p.order_id = o.id;
```

By the time of the join each branch has one row per order, so nothing gets multiplied. `LEFT JOIN` keeps orders with no payment yet, and `COALESCE` turns their `NULL` into 0.

## 3. Test data needs several children in both tables

With one item and one payment, 1 × 1 is still 1, and the test passes even though the SQL is wrong. Create an order with 3 items and 2 payments and check both totals. For an existing query, drop the `GROUP BY` and count rows before and after each `JOIN`; an unexpected increase means fan-out.

## Follow-up questions

- **Does `SUM(DISTINCT amount)` fix it?** No. Two payments of the same amount would be counted once.
- **Count chapters and lessons in one query?** `COUNT(DISTINCT ch.id)` for chapters, `COUNT(l.id)` for lessons.
- **Trap:** Adding `DISTINCT` to the `SELECT` to remove duplicates. It runs after `SUM` has finished adding, so the total stays wrong.
