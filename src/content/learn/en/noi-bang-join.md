---
title: Joining tables with JOIN
goal: Get data from two tables in one query, and understand how the rows are paired up.
minutes: 15
---

Lan writes the category name on every expense: "Food", "Food", "Fod", "Food". The third has a typo, and the report grows a strange extra category. The next day Lan wants to rename "Food" to "Eating out" and has to change hundreds of rows. Miss one and the figures are off again.

The sample expense tracker avoids this by writing each category name just once, in the `category` table. An expense keeps only a number, `category_id`, which is the `id` of its category. Renaming a category changes exactly one row.

The price is that when you open `expense`, all you see is numbers.

## Turn the number back into a name

These are the expenses from 7 to 12 December: morning coffee, the electricity bill, a wedding gift and a parking pass. `BETWEEN a AND b` runs from `a` to `b`, including both ends:

```sql run
SELECT spent_on, note, category_id
FROM expense
WHERE spent_on BETWEEN '2026-12-07' AND '2026-12-12'
ORDER BY spent_on;
```

```output
  spent_on  |      note       | category_id
------------+-----------------+-------------
 2026-12-07 | Cà phê sáng     |           1
 2026-12-08 | Tiền điện       |           3
 2026-12-10 | Mừng cưới       |
 2026-12-12 | Gửi xe tháng 12 |           2
```

What is category 3? You have to go and look in `category`, the way a call log shows only phone numbers and you check your contacts to see who called. `JOIN` does that lookup for the whole table in one go:

```sql run
SELECT e.spent_on, e.note, c.name
FROM expense e
JOIN category c ON c.id = e.category_id
WHERE e.spent_on BETWEEN '2026-12-07' AND '2026-12-12'
ORDER BY e.spent_on;
```

```output
  spent_on  |      note       |  name
------------+-----------------+---------
 2026-12-07 | Cà phê sáng     | Ăn uống
 2026-12-08 | Tiền điện       | Nhà ở
 2026-12-12 | Gửi xe tháng 12 | Đi lại
```

`JOIN category c` names the table to add. `ON c.id = e.category_id` says which rows belong together: the category's `id` equals the number the expense holds.

`e` and `c` are short names for the two tables, to save typing. Once you give a table a short name you have to use it; `expense.note` would now be an error.

There were four rows before the join and there are three after it. The wedding gift, "Mừng cưới", is gone.

## Pair by pair

You can do the machine's work by hand. Take each expense and look in `category` for rows that make the `ON` condition true.

The coffee holds a 1 and finds "Ăn uống" (food and drink), which makes one row. The electricity holds a 3 and finds "Nhà ở" (housing), one row. The wedding gift has an empty `category_id`, so no category matches, and with no pair there is no row to write. The parking pass holds a 2 and finds "Đi lại" (transport).

That is the whole rule of `JOIN`: every matching pair gives one row. Food and drink has five expenses, so its name appears in five rows. A category with no expenses does not appear at all. Keeping rows without a partner takes a `LEFT JOIN`, the next lesson. The result is only a temporary table made for you; the two original tables are unchanged.

The machine does not usually search all of `category` for each expense, as you just did. One method PostgreSQL often uses is to read `category` once, put it into a hash table (what a `HashMap` is inside) by `id`, and look each expense up directly. It picks a method to suit the sizes of the two tables, and they all give the same rows.

## The wrong pairing nobody reports

The machine pairs by the condition you wrote, even when that condition makes no sense:

```sql run
SELECT e.note, c.name
FROM expense e
JOIN category c ON c.id = e.id
ORDER BY e.id
LIMIT 3;
```

```output
        note         |  name
---------------------+---------
 Tiền phòng tháng 12 | Ăn uống
 Đổ xăng             | Đi lại
 Phở bò              | Nhà ở
```

The rent is filed under food and the beef phở under housing. This query compares the expense's own `id` with the category's `id`. Both are numbers, so the machine sees nothing wrong. The petrol, "Đổ xăng", is right by luck, and rows like that are what make people trust the rest. After writing a `JOIN`, check a few rows whose answer you know for certain.

One kind of mix-up does get stopped:

```sql fails
SELECT id, note, name
FROM expense
JOIN category ON category.id = expense.category_id;
```

```output
ERROR:  column reference "id" is ambiguous
```

`ambiguous` means it can be read in two ways. Both tables have an `id`, and PostgreSQL will not guess which one you want. Once tables are joined, put the table name in front of every column. A column that exists in one table today may exist in both next year, and a query that worked fine suddenly fails.

## Your turn

List product names with their category names. Both tables have a column called `name`, so give them new names with `AS`.

## Check yourself

::::deep[`category` has 5 rows, but joining it with `expense` shows only 4 category names. Why?]
One category has no expenses, so it forms no pair. `JOIN` returns only matching pairs.
::::

::::deep[You rename "Giải trí" in `category`. Which name do old expenses show?]
The new one. An expense holds only the number 4, and the name is looked up in `category` each time the `SELECT` runs.
::::

::::deep[What happens if the pairing condition is always true, such as `ON true`?]
Every expense is paired with every category: 14 × 5 = 70 rows. When the number of rows suddenly explodes, look at the `ON` condition first.
::::

## When an interviewer asks

:::interview[Which rows does an INNER JOIN return?]{level=junior}
**One result row for every pair of rows that makes the ON condition true. Rows without a partner are dropped.**

`JOIN` on its own means `INNER JOIN`. A row that matches several rows on the other side is repeated, so summing its money after the join can easily count it twice.
:::
