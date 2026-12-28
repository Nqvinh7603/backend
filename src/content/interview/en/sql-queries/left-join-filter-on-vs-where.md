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

With `INNER JOIN`, a condition in `ON` or `WHERE` gives the same result. With `LEFT JOIN`, `WHERE` runs after the join, so it also drops the rows whose right side is NULL.

| Join + where the right-table condition goes | Unmatched left row |
|---|---|
| `INNER JOIN`, in `ON` or `WHERE` | Dropped (same either way) |
| `LEFT JOIN`, in `ON` | Kept, right columns = NULL |
| `LEFT JOIN`, in `WHERE` | Dropped: becomes an `INNER JOIN` |

**3 points to say:**

1. INNER: `ON` or `WHERE` is the same.
2. LEFT: filtering the right table in `WHERE` makes it inner.
3. Right table in `ON`, left table in `WHERE`.

## 1. Filtering in `WHERE` loses customers with no PAID order

A shop has three customers: two have `PAID` orders and one has never bought anything. A report counting `PAID` orders per customer should print three rows, with 0 for the last one. The first query prints two:

```sql
-- WRONG: customers without a PAID order disappear
SELECT c.id, COUNT(o.id) FROM customer c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID' GROUP BY c.id;
-- RIGHT: the right table's condition goes in ON
... LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID' ...
```

The second query filters while matching. A customer with no matching order stays, the right columns are NULL, and `COUNT(o.id)` gives 0.

## 2. `NULL = 'PAID'` is UNKNOWN, so the row goes

Right after the `LEFT JOIN` that third customer is still there, with `o.status` set to NULL. Then `WHERE` evaluates `NULL = 'PAID'`, gets UNKNOWN, and keeps only rows that are TRUE. The optimizer sees this too and simply runs the query as an inner join.

## 3. Left-table conditions still belong in `WHERE`

To report only on customers in Hue, write `WHERE c.city = 'Huế'`. Put that in `ON` and customers from everywhere else still show up with 0 orders, because a `LEFT JOIN` keeps every row of the left table.

## Follow-up questions

- **When do you filter the right table in `WHERE` on purpose?** To find customers with no orders at all: `WHERE o.id IS NULL`.
- **Why does `COUNT(*)` give 1 instead of 0?** The customer row survives the `LEFT JOIN`; count a right-table column like `COUNT(o.id)`.
- **Trap:** The optimizer treats `ON` and `WHERE` alike only for `INNER JOIN`. Move a condition to `WHERE` in a `LEFT JOIN` and the report loses customers without any error.
