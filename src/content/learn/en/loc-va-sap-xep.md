---
title: Filtering and sorting
goal: Get exactly the rows you need, in the right order, with WHERE, ORDER BY and LIMIT.
minutes: 15
---

December is nearly over and you want to know which three expenses were the largest. With 14 rows you can find them by eye, with 14,000 you cannot. You could load everything into Java and filter with a stream, but then the database sends 14,000 rows when you only need three.

It is better to put the conditions in the SQL query, so that the database sends back only those three rows.

## Get the top three with WHERE, ORDER BY and LIMIT

This query gets the three largest expenses from 5 December on:

```sql run
SELECT spent_on, note, amount
FROM expense
WHERE spent_on >= '2026-12-05'
ORDER BY amount DESC, id
LIMIT 3;
```

```output
  spent_on  |       note       | amount
------------+------------------+--------
 2026-12-10 | Mừng cưới        | 500000
 2026-12-08 | Tiền điện        | 412000
 2026-12-05 | Đi chợ cuối tuần | 320000
```

They are a wedding gift, the electricity bill and a weekend trip to the market.

The new lines come after `FROM`. `WHERE` sets a condition and keeps the rows that meet it, like `filter` on a stream. `ORDER BY` sorts, from high to low when you write `DESC` and from low to high when you do not. `LIMIT 3` keeps the first three.

The `id` after the comma is for ties: when two amounts are equal, the smaller `id` comes first. You can sort by a column even if it is not in the `SELECT`.

Dates are written year-month-day, in single quotes. Comparisons look much like Java: `<`, `<=`, `>`, `>=`. Equality, though, is a single `=`, and "not equal" is `<>`.

You write `SELECT` first, but you can think of PostgreSQL as processing the query in another order:

1. `FROM`: take the rows of the table.
2. `WHERE`: test each row and keep it if the condition is true.
3. `SELECT`: pick out the columns you asked for.
4. `ORDER BY`: sort what is left.
5. `LIMIT`: keep the first few.

`LIMIT` comes last, so it cuts after the sorting. That is how you get the three biggest expenses. If it cut before sorting, you would get any three expenses.

## Without ORDER BY the row order is not fixed

Run a query without `ORDER BY`, see the rows come out neatly by `id`, and it is tempting to think they always will. Change one row in the middle and run the `SELECT` again. The `UPDATE` below turns the beef phở into chicken phở; the lesson on adding, changing and deleting explains it properly:

```sql run
SELECT id, note FROM expense WHERE spent_on <= '2026-12-05';
UPDATE expense SET note = 'Phở gà' WHERE id = 3;
SELECT id, note FROM expense WHERE spent_on <= '2026-12-05';
```

```output
 id |        note
----+---------------------
  1 | Tiền phòng tháng 12
  2 | Đổ xăng
  3 | Phở bò
  4 | Đi chợ cuối tuần
  5 | Vé xem phim

UPDATE 1
 id |        note
----+---------------------
  1 | Tiền phòng tháng 12
  2 | Đổ xăng
  4 | Đi chợ cuối tuần
  5 | Vé xem phim
  3 | Phở gà
```

Expense number 3 jumped to the end. PostgreSQL did not sort anything either time. It stores rows in pages, which are blocks of data on disk, and returns rows in the order it reads them. When you change a row, the new version is written into free space, so its position moves. The order can also change when the table grows or PostgreSQL picks another way to read it. If you need an order, state it with `ORDER BY`.

## Search text with LIKE and ILIKE

You want to see this month's coffee expenses. The notes do not follow one pattern, so look for "cà phê" (coffee) anywhere in them:

```sql run
SELECT note, amount
FROM expense
WHERE note ILIKE '%cà phê%'
ORDER BY id;
```

```output
      note      | amount
----------------+--------
 Cà phê sáng    |  35000
 Mua cà phê hạt | 180000
```

`%` stands for any run of characters, including none at all. `ILIKE` ignores upper and lower case. `LIKE` matches patterns in the same way but is case-sensitive, so with `LIKE` you would lose the row `Cà phê sáng` because of its capital `C`. `ILIKE` exists only in PostgreSQL and a few other databases, so it may not work if you switch to another one.

If you are used to Java, it is easy to put a string in double quotes:

```sql fails
SELECT note, amount
FROM expense
WHERE note = "Tiền điện";
```

```output
ERROR:  column "Tiền điện" does not exist
```

The message says there is no column `Tiền điện`. PostgreSQL reads it as a column name, because in SQL double quotes wrap the names of columns and tables. Strings always take single quotes.

## Use parentheses when WHERE has both AND and OR

Each expense keeps the number of its category in `category_id`: 1 is food and drink, 2 is transport. You want the expenses in these two, from 100,000 đồng up:

```sql run
SELECT category_id, note, amount
FROM expense
WHERE category_id = 1 OR category_id = 2 AND amount >= 100000
ORDER BY amount;
```

```output
 category_id |       note       | amount
-------------+------------------+--------
           1 | Cà phê sáng      |  35000
           1 |                  |  45000
           1 | Phở gà           |  50000
           2 | Gửi xe tháng 12  | 120000
           1 | Mua cà phê hạt   | 180000
           2 | Vé xe về quê     | 280000
           1 | Đi chợ cuối tuần | 320000
```

The 35,000 đồng coffee is still in the result. PostgreSQL evaluates `AND` before `OR`, just as multiplication comes before addition, so it read the condition as "category 1 at any price, or category 2 from 100,000". Add a pair of parentheses so that `OR` is evaluated first:

```sql run
SELECT category_id, note, amount
FROM expense
WHERE (category_id = 1 OR category_id = 2) AND amount >= 100000
ORDER BY amount;
```

```output
 category_id |       note       | amount
-------------+------------------+--------
           2 | Gửi xe tháng 12  | 120000
           1 | Mua cà phê hạt   | 180000
           2 | Vé xe về quê     | 280000
           1 | Đi chợ cuối tuần | 320000
```

Whenever a condition has both `AND` and `OR`, write the parentheses, even where they are optional. The next reader will not have to remember which goes first.

## Your turn

Find the shop's three cheapest devices still on sale. You need `WHERE`, `ORDER BY` and `LIMIT`, and parentheses in one place.

## Check yourself

::::deep[Your query has no `ORDER BY`, yet ten runs gave the right order. Can you rely on it?]
No. Those ten times PostgreSQL happened to read the pages in the same way. One changed row or a bigger table is enough to change the order.
::::

::::deep[Why add `id` at the end of `ORDER BY amount` when you use `LIMIT 3`?]
When two amounts are equal, `amount` cannot decide which comes first, so each run may return a different one. `id` never repeats, so the order is fixed.
::::

::::deep[What does `WHERE note LIKE 'Vé%'` find, and what does it miss?]
It finds notes that **start** with `Vé` (ticket), such as `Vé xem phim`. It misses `Mua vé số`, where the word is in the middle and in lower case.
::::

## When an interviewer asks

:::interview[In what order does a SELECT without ORDER BY return rows?]{level=junior}
**No order is guaranteed.**

The database is free to choose the fastest way to read the table and return rows as it meets them. That order changes when data is updated, when an index (a lookup structure, covered later) is added, or when the table grows. For paging or for "the latest ones", write `ORDER BY`, with a column that never repeats at the end.
:::
