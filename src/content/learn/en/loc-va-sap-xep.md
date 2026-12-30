---
title: Filtering and sorting
goal: Get exactly the rows you need, in the right order, with WHERE, ORDER BY and LIMIT.
minutes: 15
---

December is nearly over and you want to know which three expenses were the largest. If the table has 14,000 rows and you load everything into Java to filter with a stream, the database sends all 14,000 when you only need three. Put the conditions in the SQL query, and it sends back only those three rows.

## Get the top three with WHERE, ORDER BY and LIMIT

**`WHERE` keeps the rows that meet a condition, `ORDER BY` sorts them, and `LIMIT` keeps the first few.**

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

They are a wedding gift, the electricity bill and a weekend trip to the market. You can think of PostgreSQL as processing the query in this order:

1. `FROM`: take the rows of the table.
2. `WHERE`: test each row and keep it if the condition is true, like `filter` on a stream.
3. `SELECT`: pick out the columns you asked for.
4. `ORDER BY`: sort what is left, from high to low with `DESC`, from low to high without it.
5. `LIMIT`: cut after the sorting, so you get the three largest.

When two amounts are equal, the smaller `id` comes first. A column you sort by does not have to be in the `SELECT`.

Dates are written year-month-day, in single quotes. Comparisons look much like Java: `<`, `<=`, `>`, `>=`. Equality, though, is a single `=`, and "not equal" is `<>`.

## Without ORDER BY the row order is not fixed

**If you need an order, state it with `ORDER BY`. Without it, even changing one row can change the order.**

The `UPDATE` below turns the beef phở into chicken phở; the lesson on adding, changing and deleting explains it properly:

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

Expense number 3 jumped to the end. PostgreSQL stores rows in pages, which are blocks of data on disk, and returns rows in the order it reads them. The new version of a changed row is written into free space, so its position moves.

The order can also change when the table grows or PostgreSQL picks another way to read it.

## Search text with LIKE and ILIKE

**`LIKE` and `ILIKE` search text by pattern, and `%` stands for any run of characters, including none at all.**

This finds "cà phê" (coffee) anywhere in a note:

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

| | Case-sensitive | In the query above |
| --- | --- | --- |
| `LIKE` | Yes | Loses the row `Cà phê sáng` because of its capital `C` |
| `ILIKE` | No. Exists only in PostgreSQL and a few other databases | Finds both rows |

Strings in SQL always take single quotes. Double quotes wrap the names of columns and tables, so if you write a string as in Java, PostgreSQL looks for a column called `Tiền điện`:

```sql fails
SELECT note, amount
FROM expense
WHERE note = "Tiền điện";
```

```output
ERROR:  column "Tiền điện" does not exist
```

## Use parentheses when WHERE has both AND and OR

**PostgreSQL evaluates `AND` before `OR`, so whenever a condition has both, write the parentheses, even where they are optional.**

`category_id` keeps the number of the category: 1 is food and drink, 2 is transport. You want the expenses in these two, from 100,000 đồng up:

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

The 35,000 đồng coffee is still there, because the condition was read as "category 1 at any price, or category 2 from 100,000". Add parentheses so that `OR` is evaluated first:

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
