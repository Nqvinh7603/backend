---
title: Joining tables with JOIN
goal: Get data from two tables in one query, and understand how the rows are paired up.
minutes: 15
---

Suppose every expense stored its category name: "Food", "Food", "Fod", "Food". The third one has a typo, and now your report shows a strange extra category. To rename "Food" to "Eating out" you must change hundreds of rows, and one missed row makes the figures wrong.

## In plain words

The cure is to write the category name **once**, in the `category` table. Each expense keeps only a number, `category_id`, which is the `id` of its category. Renaming a category then changes exactly one row.

The price is that `expense` on its own shows you only numbers. `JOIN` **puts rows of two tables together** according to a condition, turning the number back into a name.

It works like the contacts on your phone. The call log stores numbers; the contacts store a number and a name. To see who called, you look the number up in the contacts.

## Try it

Four expenses from 7 to 12 December, before joining: morning coffee, the electricity bill, a wedding gift and a parking pass.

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

`BETWEEN a AND b` runs from `a` to `b`, including both ends. Now add the `category` table:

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

- `expense e` gives the table a short name, so you can write `e.note`. Once it has a short name you must use it: `expense.note` gives an error.
- `JOIN category c` is the table to add.
- `ON c.id = e.category_id` is the pairing condition: two rows belong together when the category's `id` equals the number the expense holds.

The wedding gift, "Mừng cưới", is gone. The next part shows why.

## Inside the machine

Go through `expense` row by row. For each row, look in `category` for rows that make the `ON` condition true:

| Expense | Number it holds | Found in `category` | Result |
| --- | --- | --- | --- |
| Cà phê sáng | 1 | `1, Ăn uống` | 1 joined row |
| Tiền điện | 3 | `3, Nhà ở` | 1 joined row |
| Mừng cưới | empty | nothing | dropped |
| Gửi xe tháng 12 | 2 | `2, Đi lại` | 1 joined row |

That is the entire rule: **every pair of rows that satisfies the condition gives one result row**. Three things follow from it:

- A row without a partner does not appear. Keeping it takes a `LEFT JOIN`, the next lesson.
- A category with five expenses takes part in five result rows.
- The result is a temporary table made for you. The two original tables are unchanged.

Does the machine have to search all of `category` for every expense? Usually not. One method PostgreSQL often uses is what you did with a `Map` in Java: read `category` once, put it in a hash table (what a `HashMap` is inside) by `id`, then look up each expense's number directly. It picks the fastest method for the sizes of the two tables. Every method gives the same rows.

## Common mistakes

**Pairing the wrong columns.** This reports no error, but the result is wrong:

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

The rent is filed under food and the phở under housing. The petrol, "Đổ xăng", is right only by luck. The query compares the expense's own `id` with the category's `id`. Both are numbers, so PostgreSQL accepts it. Before you trust a `JOIN`, check a few rows whose answer you already know.

**Not saying which table a column belongs to.**

```sql fails
SELECT id, note, name
FROM expense
JOIN category ON category.id = expense.category_id;
```

```output
ERROR:  column reference "id" is ambiguous
```

`ambiguous` means "this can be read in two ways". Both tables have an `id`, and PostgreSQL will not guess. Once you join tables, put the table name (or its short name) in front of **every** column, even one that exists in only one table today. Tomorrow it may exist in both.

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
