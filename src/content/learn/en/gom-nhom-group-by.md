---
title: Grouping with GROUP BY
goal: Work out totals and counts per group, and understand why grouping limits what you can SELECT.
minutes: 16
---

The most important question for an expense tracker is "how much did each category cost this month?". In Java you went through the list and added amounts into a `Map`. SQL does it in one query, and sends back a few totals in place of the whole table.

## In plain words

An **aggregate function** takes many rows and returns one value: `SUM` adds, `COUNT` counts, `AVG` averages, `MIN` and `MAX` pick the smallest and largest.

`GROUP BY` splits the rows into groups before the calculation. Picture tipping a stack of receipts onto a table, sorting them into piles by kind, then adding up each pile. Every pile gives exactly **one** result row.

## Try it

Without `GROUP BY`, the whole table is one pile:

```sql run
SELECT COUNT(*) AS items, SUM(amount) AS total, MAX(amount) AS biggest
FROM expense;
```

```output
 items |  total  | biggest
-------+---------+---------
    14 | 5717000 | 3200000
```

Add `GROUP BY` to calculate per category:

```sql run
SELECT c.name, COUNT(*) AS items, SUM(e.amount) AS total
FROM expense e
JOIN category c ON c.id = e.category_id
GROUP BY c.name
HAVING SUM(e.amount) >= 400000
ORDER BY total DESC;
```

```output
  name   | items |  total
---------+-------+---------
 Nhà ở   |     2 | 3612000
 Ăn uống |     5 |  630000
 Đi lại  |     3 |  480000
```

From top to bottom: housing, food and drink, transport.

- `GROUP BY c.name`: rows with the same category name go into one pile.
- `SUM(e.amount)`: add up the money in each pile.
- `HAVING`: filter the **piles** after the calculation. Entertainment has only 345,000 đồng, so it is dropped.

The plain `JOIN` already dropped the two expenses without a category. To include them, use a `LEFT JOIN`; they all land in one NULL pile.

## Inside the machine

This is the order from the lesson on filtering and sorting, with two more steps:

1. `FROM`, `JOIN`: take the rows and pair them.
2. `WHERE`: drop some **rows**.
3. `GROUP BY`: split rows into piles and work out the aggregates.
4. `HAVING`: drop some **piles**.
5. `SELECT`: work out the result columns.
6. `ORDER BY`: sort.
7. `LIMIT`: cut off everything after the first few.

The grouping itself is familiar: a hash table with the category name as the key and the total so far as the value. Each row read is added under its key, just like the `Map` you wrote. PostgreSQL may also sort the rows first and add up neighbours.

This order explains rules that otherwise look arbitrary:

- `WHERE SUM(amount) > 400000` is refused, because at step 2 there are no totals yet.
- `WHERE total > 400000` is refused as well, because the name `total` is not given until step 5.
- `ORDER BY total` works, because step 6 comes later.

If `WHERE` can do the filtering, do not leave it to `HAVING`: dropping rows early means less to group.

## Common mistakes

**Selecting a column that is not part of the group.**

```sql fails
SELECT category_id, note, SUM(amount)
FROM expense
GROUP BY category_id;
```

```output
ERROR:  column "expense.note" must appear in the GROUP BY clause or be used in an aggregate function
```

Category 1 has five expenses, so five notes, but the result has just one row for it. PostgreSQL cannot tell which note to print, so it refuses. There are three ways out, depending on your question: remove `note`, add `note` to `GROUP BY` for smaller piles, or aggregate it, for example `MAX(note)`.

**Counting with `COUNT(*)` after a `LEFT JOIN`.** `COUNT(*)` counts **rows**, while `COUNT(column)` counts the rows where that column is **not NULL**:

```sql run
SELECT c.name, COUNT(*) AS row_count, COUNT(e.id) AS expense_count
FROM category c
LEFT JOIN expense e ON e.category_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id;
```

```output
   name   | row_count | expense_count
----------+-----------+---------------
 Ăn uống  |         5 |             5
 Đi lại   |         3 |             3
 Nhà ở    |         2 |             2
 Giải trí |         2 |             2
 Sức khoẻ |         1 |             0
```

Health, "Sức khoẻ", has no expenses, yet `COUNT(*)` says 1, because the `LEFT JOIN` still keeps one row for it. `COUNT(e.id)` gives the right answer, 0. The query groups by `c.id` as well, so that two categories that happened to share a name would not be merged.

`SUM` and `AVG` skip NULL too. The `SUM` of a pile with no values at all is NULL, not 0. If you need 0, write `COALESCE(SUM(e.amount), 0)`.

## Your turn

Count orders by status, and how many of them used a coupon. Two counts, one `SELECT`.

## Check yourself

::::deep[You want totals for December only. Does the date filter go in `WHERE` or `HAVING`?]
In `WHERE`. The date belongs to each row, and rows from other months have to go **before** the adding starts.
::::

::::deep[A table has 14 rows. How many rows does `GROUP BY id` give?]
14. `id` never repeats, so each pile holds one row and nothing gets combined.
::::

::::deep[Why total in SQL instead of loading everything into Java and adding it there?]
PostgreSQL sits right next to the data, so only a few totals have to be sent. Loading the table sends every row over the network and into your program's memory.
::::

## When an interviewer asks

:::interview[What is the difference between WHERE and HAVING?]{level=junior}
**`WHERE` filters rows before grouping. `HAVING` filters groups after the calculation.**

So `HAVING` can use `SUM` and `COUNT`, and `WHERE` cannot. Take "categories above 400,000 đồng in December": the month goes in `WHERE`, the total goes in `HAVING`. Any condition that can go in `WHERE` should, so there are fewer rows to group.
:::
