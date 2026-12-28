---
title: Grouping with GROUP BY
goal: Work out totals and counts per group, and understand why grouping limits what you can SELECT.
minutes: 16
---

"How much did each category cost this month?" is a common question when you use an expense tracker. In Java you went through the list and added amounts into a `Map`. In SQL you write one query; PostgreSQL works out the totals and sends back a few rows.

## Totals and counts per group with SUM, COUNT and GROUP BY

Start with figures for the whole table:

```sql run
SELECT COUNT(*) AS items, SUM(amount) AS total, MAX(amount) AS biggest
FROM expense;
```

```output
 items |  total  | biggest
-------+---------+---------
    14 | 5717000 | 3200000
```

`COUNT` counts, `SUM` adds, `MAX` picks the largest. There are also `MIN` for the smallest and `AVG` for the average. They take many rows and return one value, which is why they are called aggregate functions.

To get figures for each category, add `GROUP BY`. It puts rows with the same value in a column into one group, much like sorting receipts into piles by kind and adding up each pile. The aggregate functions work on each group, and every group gives exactly one result row:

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

From top to bottom: housing, food and drink, transport. `HAVING` drops groups whose total is under 400,000. Entertainment came to only 345,000, so it is not in the result. The two expenses without a category are missing too, but for another reason: the plain `JOIN` had already dropped them. With a `LEFT JOIN`, both would be put into one group whose name is NULL.

PostgreSQL can group the way you did with a `Map`: it builds a hash table with the category name as the key and the total so far as the value, and adds each row it reads under that row's key. Sometimes it sorts the rows first, so that rows of the same group are next to each other, and then adds them up.

Because each group gives only one result row, `SELECT` cannot return every column. Try to get the note as well:

```sql fails
SELECT category_id, note, SUM(amount)
FROM expense
GROUP BY category_id;
```

```output
ERROR:  column "expense.note" must appear in the GROUP BY clause or be used in an aggregate function
```

Category 1 has five expenses, so five notes, but the group gives only one result row. PostgreSQL cannot know which note to return, so it reports an error. There are three ways to fix it: remove `note` from `SELECT`, put `note` into `GROUP BY` to make smaller groups, or use an aggregate function such as `MAX(note)`.

## The order in which WHERE, GROUP BY and HAVING run

`WHERE` and `HAVING` both filter, but they run at different times. This is the order from the lesson on filtering and sorting, now with two more steps, `GROUP BY` and `HAVING`:

1. `FROM`, `JOIN`: take the rows and pair them.
2. `WHERE`: drop some rows.
3. `GROUP BY`: make the groups and work out the aggregates.
4. `HAVING`: drop some groups.
5. `SELECT`: work out the result columns.
6. `ORDER BY`: sort.
7. `LIMIT`: keep the first few.

At step 2 no totals have been worked out yet, so `WHERE SUM(amount) > 400000` gives an error. `WHERE total > 400000` gives one too, because the name `total` is not given until step 5. `ORDER BY total` works because it comes later.

If a condition can go in `WHERE`, put it there. PostgreSQL does not have to group or add up a row that was dropped early.

## COUNT(*) with LEFT JOIN counts an empty group as 1

Lan wants to count the expenses of all five categories, empty ones included, so the query uses `LEFT JOIN`:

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

Health, "Sức khoẻ", has no expenses, yet `COUNT(*)` says 1. `COUNT(*)` counts rows, and the `LEFT JOIN` still keeps one row for health, with every expense column NULL. `COUNT(e.id)` counts only the rows where `e.id` is not NULL, so it says 0. The query also groups by `c.id`, so that two categories that happened to share a name would not be merged.

`SUM` and `AVG` skip NULL as well. However, if a group has nothing but NULLs, `SUM` returns NULL, not 0. To show 0, write `COALESCE(SUM(e.amount), 0)`.

## Your turn

Count orders by status, and how many of them used a coupon. Two counts, one `SELECT`.

## Check yourself

::::deep[You want totals for December only. Does the date filter go in `WHERE` or `HAVING`?]
In `WHERE`. The date belongs to each row, and rows from other months have to go **before** the adding starts.
::::

::::deep[A table has 14 rows. How many rows does `GROUP BY id` give?]
14. `id` never repeats, so each group holds one row and no rows are combined.
::::

::::deep[Why total in SQL instead of loading everything into Java and adding it there?]
PostgreSQL reads and adds up the data on the database server itself, so only a few totals have to be sent. Loading the table sends every row over the network and into your program's memory.
::::

## When an interviewer asks

:::interview[What is the difference between WHERE and HAVING?]{level=junior}
**`WHERE` filters rows before grouping. `HAVING` filters groups after the calculation.**

So `HAVING` can use `SUM` and `COUNT`, and `WHERE` cannot. Take "categories above 400,000 đồng in December": the month goes in `WHERE`, the total goes in `HAVING`. Any condition that can go in `WHERE` should, so there are fewer rows to group.
:::
