---
title: "Does it matter whether a condition goes in ON or WHERE, and why does a WHERE filter break a LEFT JOIN?"
level: mid
access: pro
order: 240
subtopic: joins-subqueries
tags: [join, outer-join]
posts: [bai-tap-sql-join-group-by, database-erd-join-group-by, join-algorithm-va-partition]
related: [sql-join-types-inner-left-self, count-star-vs-count-column, sql-null-pitfalls-not-in-avg]
quiz:
  question: "`customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'PAID'`. What happens to customers with no orders?"
  options:
    - "They still appear, with NULL in the `o` columns"
    - "They are dropped, because `WHERE` runs after the join and NULL fails the test"
    - "Syntax error: you cannot filter the right table of a `LEFT JOIN` in `WHERE`"
    - "They are dropped only on MySQL; PostgreSQL keeps them"
  answer: 1
  why: "A right-table condition in `WHERE` removes rows where `o.status` is NULL, turning the LEFT JOIN into an inner join. To keep customers with zero orders, put `o.status = 'PAID'` in the `ON` clause."
  wrong:
    - "The `LEFT JOIN` does keep them with NULLs, but then `WHERE o.status = 'PAID'` sees NULL and removes them."
    - "The query is valid and runs fine. Its result is just the same as an inner join."
    - "This is standard SQL behaviour; MySQL and PostgreSQL return the same result."
---

## Short answer

With `INNER JOIN`, a condition in `ON` or `WHERE` gives **the same result**. With `LEFT JOIN` it's **completely different**: `WHERE` runs **after** the join and drops rows whose right side is NULL.

| Join + where the right-table condition goes | Unmatched left row |
|---|---|
| `INNER JOIN`, in `ON` or `WHERE` | Dropped (same either way) |
| `LEFT JOIN`, in `ON` | Kept, right columns = NULL |
| `LEFT JOIN`, in `WHERE` | Dropped: becomes an `INNER JOIN` |

**3 points to say:**

1. INNER: `ON` or `WHERE` is the same.
2. LEFT: filtering the right table in `WHERE` makes it inner.
3. Right table → `ON`, left table → `WHERE`.

## 1. A wrong and a right example?

Like a student list with exam scores: filter "math scores" while matching and students who skipped still keep their name; filter after matching and they vanish.

```sql
-- WRONG: customers without a PAID order disappear
SELECT c.id, COUNT(o.id) FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID' GROUP BY c.id;
-- RIGHT: the right table's condition goes in ON
... LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID' ...
```

## 2. Why does `WHERE` drop the row?

A customer with no PAID order has `o.status` NULL. `NULL = 'PAID'` is **unknown**, so `WHERE` drops the row, and the database even turns the join into an inner join.

## Follow-up questions

- **When do you put it in `WHERE` on purpose?** `WHERE o.id IS NULL` to find customers with **no** orders.
- **Why does `COUNT(*)` give 1 instead of 0?** The customer row survives the `LEFT JOIN`; count a right-table column like `COUNT(o.id)`.
- **Trap:** "`ON` and `WHERE` are always equivalent; the optimizer handles it." Only true for `INNER JOIN`.
