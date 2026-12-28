---
title: Filtering and sorting
goal: Get exactly the rows you need, in the right order, with WHERE, ORDER BY and LIMIT.
minutes: 15
---

December is nearly over and you want to know which three expenses ate the most money. With 14 rows you can see it by eye. With 14,000 you cannot. You could load everything into Java and filter with a stream, but then 14,000 rows travel so that you can use three.

It is better to say what you want in the query itself.

## The three biggest

Counting from 5 December:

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

You write `SELECT` first, but the query is understood in another order:

1. `FROM`: take the rows of the table.
2. `WHERE`: test each row and keep it if the condition is true.
3. `SELECT`: pick out the columns you asked for.
4. `ORDER BY`: sort what is left.
5. `LIMIT`: keep the first few.

`LIMIT` comes last, so it cuts after the sorting. That is how you get the three biggest expenses. If it cut first, you would get some three expenses.

## Leaving ORDER BY out

Run a query without `ORDER BY`, see the rows come out neatly by `id`, and it is tempting to think they always will. Change one row in the middle and ask again. The `UPDATE` below turns the beef phở into chicken phở; the lesson on adding, changing and deleting explains it properly:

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

Expense number 3 jumped to the end. PostgreSQL never sorted anything. It reads the pages and returns rows as it meets them. When you change a row, the new version is written into free space, so the position moves. A growing table or a different route through the data changes the order too. If you need an order, write it down.

## Searching text

How much went on coffee this month? The notes are worded in all sorts of ways, so look for "cà phê" (coffee) anywhere in them:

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

`%` stands for any run of characters, including none at all. `ILIKE` ignores upper and lower case. Its sibling `LIKE` does not, and with `LIKE` you would lose the row `Cà phê sáng` because of its capital `C`. `ILIKE` belongs to PostgreSQL and a few other databases, so do not count on it elsewhere.

With Java habits, sooner or later you will put text in double quotes:

```sql fails
SELECT note, amount
FROM expense
WHERE note = "Tiền điện";
```

```output
ERROR:  column "Tiền điện" does not exist
```

The message says there is no column `Tiền điện`. PostgreSQL went looking for a column, because in SQL double quotes wrap the names of columns and tables. Text always takes single quotes.

## Two categories, one minimum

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

A 35,000 coffee still got in. `AND` is worked out before `OR`, just as multiplication comes before addition, so the machine read "category 1 at any price, or category 2 from 100,000". A pair of parentheses says what you meant:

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
No. Those ten times the pages happened to be read along the same route. One changed row or a bigger table is enough to change the order.
::::

::::deep[Why add `id` at the end of `ORDER BY amount` when you use `LIMIT 3`?]
When two amounts are equal, `amount` cannot say which comes first, so you may get one of them today and the other tomorrow. `id` never repeats, so the order is fixed.
::::

::::deep[What does `WHERE note LIKE 'Vé%'` find, and what does it miss?]
It finds notes that **start** with `Vé` (ticket), such as `Vé xem phim`. It misses `Mua vé số`, where the word is in the middle and in lower case.
::::

## When an interviewer asks

:::interview[In what order does a SELECT without ORDER BY return rows?]{level=junior}
**No order is guaranteed.**

The database is free to read the table by the fastest route and return rows as it meets them. That order changes when data is updated, when an index (a lookup structure, covered later) is added, or when the table grows. For paging or for "the latest ones", write `ORDER BY`, with a column that never repeats at the end.
:::
