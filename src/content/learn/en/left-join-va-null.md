---
title: LEFT JOIN and NULL
goal: Keep the rows that have no partner, and filter empty cells correctly.
minutes: 16
---

In the last lesson the 500,000 đồng wedding gift dropped out of the result because it has no category. Add up the money from that query and you would think you spent half a million less this month. The machine reports no error, because `JOIN` did exactly what it is meant to do.

## Keep every row on the left

Add the word `LEFT`:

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

`LEFT JOIN` makes one extra promise: every row of the table on the left, here `expense`, will be there. If a row finds no partner, the columns from the right table are left empty. It is like calling the register in class: an absent student is still on the list.

That empty cell has a name, NULL. The `label` column shows the reader something friendlier ("no category yet") with `COALESCE(a, b)`, which takes the first value that is not NULL.

## Empty means unknown

Now find every expense without a category. The first query is how everybody writes it the first time; the second is the right one:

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

The first returns nothing. NULL means unknown, or not there. It is not the number 0, and it is not an empty string. Compare anything with "unknown" and the answer is unknown too:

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

`t` is true, and an empty cell is NULL. If you do not know the ages of two strangers and somebody asks whether they are the same age, you cannot say, so `NULL = NULL` does not come out true either. 100 plus an unknown number is still unknown. That is why SQL has separate tests for empty cells: `IS NULL` and `IS NOT NULL`.

`WHERE` keeps a row only when its condition is true. False is dropped, and unknown is dropped as well. Remember that when you write `category_id <> 1`: the two expenses without a category disappear too, and keeping them takes `OR category_id IS NULL`.

## Which category has cost nothing

Put the other table on the left and you ask another question. With `category` on the left, every category is present. Then keep only those that found no expense:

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

The answer is health. The query tests `e.id` because it is a primary key, which a real expense never leaves empty. If it is empty, the only reason is that nothing was paired.

## A condition in the wrong place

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

Only two are left, in spite of the `LEFT JOIN`. The query is worked out as if in two steps. The pairing comes first: health has no partner, so it is kept with a NULL `e.spent_on`. Then `WHERE` asks whether NULL equals 5 December, the answer is unknown, and health is thrown out. Transport and housing were paired only with expenses from other days, so they go too.

This condition has to be there during the pairing, so it belongs in `ON`:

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

All five are back. When a `LEFT JOIN` gives fewer rows than you expected, look in `WHERE` for a column of the right-hand table.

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
The report treats "not known" as "cost nothing". The total looks tidy but says the wrong thing. Replace NULL only when the replacement is a true answer to your question.
::::

## When an interviewer asks

:::interview[With a LEFT JOIN, what is the difference between a condition in ON and one in WHERE?]{level=junior}
**A condition in `ON` decides which rows are paired. A condition in `WHERE` filters the result after pairing.**

Filtering a right-table column in `WHERE` removes the rows that were filled with NULL, so the `LEFT JOIN` gives the same result as an `INNER JOIN`. The exception is `IS NULL`, which is how you find exactly the rows without a match.
:::
