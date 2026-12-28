---
title: LEFT JOIN and NULL
goal: Keep the rows that have no partner, and filter empty cells correctly.
minutes: 16
---

In the last lesson the 500,000 đồng wedding gift dropped out of the result because it has no category. Add up the money from that query and you would think you spent half a million less this month. PostgreSQL reports no error, because `JOIN` returns only rows that match a row in the other table.

## LEFT JOIN keeps every row of the left table

To keep the expense without a category too, add the word `LEFT` before `JOIN`:

```sql run
SELECT e.note, c.name AS category,
       COALESCE(c.name, 'No category') AS label
FROM expense e
LEFT JOIN category c ON c.id = e.category_id
WHERE e.spent_on BETWEEN '2026-12-07' AND '2026-12-12'
ORDER BY e.spent_on;
```

```output
      note       | category |    label
-----------------+----------+-------------
 Cà phê sáng     | Ăn uống  | Ăn uống
 Tiền điện       | Nhà ở    | Nhà ở
 Mừng cưới       |          | No category
 Gửi xe tháng 12 | Đi lại   | Đi lại
```

`LEFT JOIN` keeps every row of the left table, the one written before the words `LEFT JOIN`, here `expense`. If a row matches nothing in the right table, the columns from the right table are left empty.

That empty cell has a name, NULL. The `label` column replaces the empty cell with "No category" using the function `COALESCE(a, b)`, which returns the first value that is not NULL.

## Comparing with NULL requires IS NULL

Now find every expense without a category. The first query uses `=`, as you would with a number, and is wrong; the second uses `IS NULL` and is right:

```sql run
SELECT id, note FROM expense WHERE category_id = NULL;
SELECT id, note FROM expense WHERE category_id IS NULL ORDER BY id;
```

```output
 id | note
----+------

 id |      note
----+----------------
  8 | Mừng cưới
 14 | Quà Giáng sinh
```

The first returns nothing. NULL means unknown, or not there. It is not the number 0, and it is not an empty string. Compare any value with NULL and the result is NULL too:

```sql run
SELECT 1 = 1 AS a,
       1 = NULL AS b,
       NULL = NULL AS c,
       NULL IS NULL AS d,
       100 + NULL AS e;
```

```output
 a | b | c | d | e
---+---+---+---+---
 t |   |   | t |
```

`t` is true, and an empty cell is NULL. When two values are both unknown, you cannot claim that they are equal, so `NULL = NULL` does not come out true either. 100 plus an unknown number is still unknown. That is why SQL has separate tests for empty cells: `IS NULL` and `IS NOT NULL`.

`WHERE` keeps a row only when its condition is true. Rows where it is false or NULL are dropped. So `category_id <> 1` (not equal to 1) also drops the two expenses without a category, and to keep them you add `OR category_id IS NULL`.

## LEFT JOIN with IS NULL finds rows without a match

Now find the category that has no expenses. Put `category` on the left so that every category is in the joined result, then keep only those that matched no expense:

```sql run
SELECT c.name
FROM category c
LEFT JOIN expense e ON e.category_id = c.id
WHERE e.id IS NULL;
```

```output
   name
----------
 Sức khoẻ
```

The answer is "Sức khoẻ" (health). The query tests `e.id` because it is the primary key, the column that identifies each row and is never NULL in a real expense. If `e.id` is NULL, that category certainly matched no expense.

## A condition in WHERE removes rows from a LEFT JOIN

Lan wants to see all five categories, with the expenses of 5 December next to those that have any:

```sql run
SELECT c.name, e.note
FROM category c
LEFT JOIN expense e ON e.category_id = c.id
WHERE e.spent_on = '2026-12-05'
ORDER BY c.id;
```

```output
   name   |       note
----------+------------------
 Ăn uống  | Đi chợ cuối tuần
 Giải trí | Vé xem phim
```

Only two are left, in spite of the `LEFT JOIN`. You can think of PostgreSQL as handling this query in two steps. The first is joining the tables: health has no partner, so it is kept with a NULL `e.spent_on`. The second is filtering with `WHERE`: comparing NULL with 5 December gives NULL, so health is dropped. Transport and housing were paired only with expenses from other days, so they go too.

This condition has to be checked while the tables are being joined, so put it in `ON`:

```sql run
SELECT c.name, e.note
FROM category c
LEFT JOIN expense e ON e.category_id = c.id
                   AND e.spent_on = '2026-12-05'
ORDER BY c.id;
```

```output
   name   |       note
----------+------------------
 Ăn uống  | Đi chợ cuối tuần
 Đi lại   |
 Nhà ở    |
 Giải trí | Vé xem phim
 Sức khoẻ |
```

The result has all five categories. When a `LEFT JOIN` gives fewer rows than you expected, look in `WHERE` for a column of the right-hand table.

## Your turn

Find people who signed up but never ordered. Before writing, ask yourself which table has to keep all its rows. That one goes on the left.

## Check yourself

::::deep[To find rows with no match, why test the right table's primary key and not a column like `note`?]
`note` can be empty in a real expense, so you could not tell "no expense" from "an expense without a note". A primary key is never empty in a real row.
::::

::::deep[There are 14 expenses and 2 have no category. How many rows does `expense LEFT JOIN category` give, and how many does `JOIN`?]
14 and 12. Each expense has at most one category, so no row is repeated. `LEFT JOIN` keeps the 2 rows without a partner as well.
::::

::::deep[What happens if you use `COALESCE(amount, 0)` for an expense whose amount is not known yet?]
The report treats "not known" as "cost nothing". You still get a total, but it means the wrong thing. Replace NULL only when the replacement is a true answer to your question.
::::

## When an interviewer asks

:::interview[With a LEFT JOIN, what is the difference between a condition in ON and one in WHERE?]{level=junior}
**A condition in `ON` decides which rows are paired. A condition in `WHERE` filters the result after pairing.**

Filtering a right-table column in `WHERE` removes the rows that were filled with NULL, so the `LEFT JOIN` gives the same result as an `INNER JOIN`. The exception is `IS NULL`, which is how you find exactly the rows without a match.
:::
