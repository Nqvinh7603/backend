---
title: Grouping with GROUP BY
goal: Work out totals and counts per group, and understand why grouping limits what you can SELECT.
minutes: 16
---

"How much did each category cost this month?" In Java you went through the list and added amounts into a `Map`. In SQL you write one query; PostgreSQL works out the totals and sends back a few rows.

## Totals and counts per group with SUM, COUNT and GROUP BY

**`GROUP BY` puts rows with the same value into one group, and every group gives exactly one result row.**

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

`COUNT` counts, `SUM` adds, `MAX` and `MIN` pick the largest and the smallest, `AVG` gives the average. They take many rows and return one value, so they are called aggregate functions. Add `GROUP BY` to get figures for each category:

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

| Not in the result | Why |
| --- | --- |
| Entertainment (Giải trí) | Its total is 345,000, and `HAVING` drops groups under 400,000 |
| Two expenses without a category | `JOIN` had already dropped them. With `LEFT JOIN`, they form one group named NULL |

PostgreSQL can add into a hash table, the way you did with a `Map`, or sort rows of the same group next to each other first and then add.

Try to get the note as well:

```sql fails
SELECT category_id, note, SUM(amount)
FROM expense
GROUP BY category_id;
```

```output
ERROR:  column "expense.note" must appear in the GROUP BY clause or be used in an aggregate function
```

Category 1 has five notes but only one result row, so PostgreSQL cannot know which note to return. There are three ways to fix it:

- Remove `note` from `SELECT`.
- Put `note` into `GROUP BY` to make smaller groups.
- Use an aggregate function such as `MAX(note)`.

## The order in which WHERE, GROUP BY and HAVING run

**`WHERE` filters rows before grouping, `HAVING` filters groups once the totals are known.**

1. `FROM`, `JOIN`: take the rows and pair them.
2. `WHERE`: drop some rows.
3. `GROUP BY`: make the groups and work out the aggregates.
4. `HAVING`: drop some groups.
5. `SELECT`: work out the result columns.
6. `ORDER BY`: sort.
7. `LIMIT`: keep the first few.

| Code | Result |
| --- | --- |
| `WHERE SUM(amount) > 400000` | Error, there is no total yet at step 2 |
| `WHERE total > 400000` | Error, the name `total` only exists from step 5 |
| `ORDER BY total` | Works |

If a condition can go in `WHERE`, put it there, because a row dropped early does not have to be grouped.

## COUNT(*) with LEFT JOIN counts an empty group as 1

**With `LEFT JOIN`, `COUNT(*)` counts the empty row too. To get 0 for an empty group, use `COUNT(e.id)`.**

Lan wants to count the expenses of all five categories, empty ones included:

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

| Function | What it counts | Health ("Sức khoẻ") |
| --- | --- | --- |
| `COUNT(*)` | Every row, including one that `LEFT JOIN` keeps with all expense columns NULL | 1 |
| `COUNT(e.id)` | Rows where `e.id` is not NULL | 0 |

The query also groups by `c.id`, so that two categories with the same name are not merged.

`SUM` and `AVG` skip NULL as well. If a group has nothing but NULLs, `SUM` returns NULL. To show 0, write `COALESCE(SUM(e.amount), 0)`.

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
