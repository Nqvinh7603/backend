---
title: Filtering and sorting
goal: Get exactly the rows you need, in the right order, with WHERE, ORDER BY and LIMIT.
minutes: 15
---

At the end of the month you want your three biggest expenses. Fetching the whole table and scanning it by eye works for 14 rows, not for 14,000. Loading everything into Java and filtering with a stream is wasteful too: 14,000 rows travel so that you can use three.

## In plain words

Three parts go after `FROM`, each with one job:

- `WHERE` keeps only the rows that meet a **condition**, like `filter` on a stream.
- `ORDER BY` **sorts** them.
- `LIMIT` takes only the **first few**.

## Try it

The three biggest expenses since 5 December:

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

- Dates are written year-month-day, in single quotes. Text goes in single quotes too.
- `DESC` means from high to low. Without it, the order is from low to high.
- `amount DESC, id`: when two amounts are equal, the smaller `id` comes first. A column you sort by does not have to be in the `SELECT`.

You can compare with `=`, `<>` (not equal), `<`, `<=`, `>` and `>=`. There is only **one** equals sign, not `==` as in Java.

To search text, use `LIKE`. The `%` sign stands for any run of characters, including none. Here is everything with coffee, "cà phê", in the note:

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

`LIKE` cares about upper and lower case; `ILIKE` does not. With `LIKE`, the row `Cà phê sáng` would be missing because of its capital `C`. `ILIKE` is not standard SQL, and many other databases do not know it.

## Inside the machine

You write `SELECT` first, but the meaning of a query follows another order:

1. `FROM`: take the rows of the table.
2. `WHERE`: test each row and keep it if the condition is true.
3. `SELECT`: pick out the columns you asked for.
4. `ORDER BY`: sort what is left.
5. `LIMIT`: cut off everything after the first few.

Since `LIMIT` comes last, it cuts after sorting. That is why you get the three **biggest** expenses and not just any three.

Without `ORDER BY`, no order is promised. Try it with the first expenses of the month. The `UPDATE` statement changes one row (from beef phở to chicken phở); you will learn it in the lesson on adding, changing and deleting:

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

Expense number 3 jumped to the end. PostgreSQL did not sort anything; it returned rows in the order it met them on the pages. Changing a row writes a new version of it into free space, so its position moved. A bigger table, another machine or another route through the data can change the order as well. If you need an order, write `ORDER BY`.

## Common mistakes

**Mixing `AND` and `OR` without parentheses.** Each expense keeps the `id` of its category in the column `category_id`. You want food (category 1) or transport (category 2), from 100,000 đồng up:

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

An expense of 35,000 still got in. `AND` is worked out before `OR`, just as multiplication comes before addition. The machine reads "category 1 at any price, or category 2 from 100,000". Add parentheses:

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

**Text in double quotes.** A habit from Java:

```sql fails
SELECT note, amount
FROM expense
WHERE note = "Tiền điện";
```

```output
ERROR:  column "Tiền điện" does not exist
```

In SQL, double quotes wrap the **name** of a column or table. PostgreSQL looks for a column called `Tiền điện` and finds none. Text always takes single quotes.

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
