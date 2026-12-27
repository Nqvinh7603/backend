---
title: LEFT JOIN and NULL
goal: Keep the rows that have no partner, and filter empty cells correctly.
minutes: 16
---

In the last lesson the 500,000 đồng wedding gift disappeared from the result because it has no category. Add up the money from that query and you seem to have spent less than you did. No error appears to warn you.

## In plain words

An empty cell in a table is called **NULL**. It means **unknown** or **not there**. NULL is not the number 0 and not an empty string. A NULL note means nobody wrote one.

`LEFT JOIN` is `JOIN` plus one promise: **every row of the left table is there**. If a row finds no partner, the columns of the right table are filled with NULL.

It is like calling the register in class: an absent student is still on the list, with an empty box next to the name.

## Try it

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

The wedding gift, "Mừng cưới", is back. `COALESCE(a, b)` takes the first value that is not NULL, which makes it handy for replacing an empty cell with readable text.

Put the other table on the left and you ask another question. Which category has no expenses?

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

The answer is health. `e.id` is a primary key, so a real expense never has it empty. It is empty only when the `LEFT JOIN` found nothing to pair.

## Inside the machine

NULL means "unknown", so comparing with it gives "unknown" too:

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

`t` is true, and an empty cell is NULL. If you do not know the age of either of two people, are they the same age? Nobody can say, so `NULL = NULL` is not true. Adding 100 to an unknown number gives an unknown number. To ask "is this cell empty?", SQL has its own tests: `IS NULL` and `IS NOT NULL`.

`WHERE` keeps only rows whose condition is **true**. False is dropped, and so is unknown. That is how rows go missing without any error.

The result of a `LEFT JOIN` query is worked out as if in two steps, and the order matters:

1. For each row on the left, find the rows on the right that make `ON` true. If there are none, fill in NULL.
2. **After that**, `WHERE` filters the joined rows.

## Common mistakes

**Writing `= NULL`.** Look for expenses without a category:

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

The first query returns 0 rows, because its condition is always "unknown". Other comparisons behave the same way: `category_id <> 1` also drops the two expenses without a category. To keep them, add `OR category_id IS NULL`.

**Filtering the right table in `WHERE`.** You want every category, with its expenses of 5 December if there are any:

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

Only two categories are left. Health was kept in step 1 with a NULL `e.spent_on`, then thrown out by `WHERE` in step 2. The `LEFT JOIN` has turned into a plain `JOIN`. Move the condition into `ON`, so that it takes part in the pairing:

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
