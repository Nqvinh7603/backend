---
title: Joining tables with JOIN
goal: Get data from two tables in one query, and understand how the rows are paired up.
minutes: 15
---

Lan writes the category name on every expense, and one typo, "Fod", gives the report a strange extra category. So the sample expense tracker writes each name once, in the `category` table, and an expense keeps only `category_id`, the `id` of its category. To see expenses with their category names, you have to read from both tables.

## JOIN syntax and the ON condition

**`JOIN` names the table to add, and `ON` gives the condition for two rows to belong together.**

These are the expenses from 7 to 12 December: morning coffee, the electricity bill, a wedding gift and a parking pass. `BETWEEN a AND b` includes both ends:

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

What is category 3? `JOIN` looks up the name for every row in one query:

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

| In the query | Meaning |
| --- | --- |
| `JOIN category c` | Adds the table `category` |
| `ON c.id = e.category_id` | The category's `id` equals the number the expense holds |
| `e`, `c` | Short names (aliases) for the two tables. Once set, you must use them: `expense.note` would be an error |

There were four rows before the join and there are three after it. The wedding gift, "Mừng cưới", is not in the result.

## How INNER JOIN pairs rows

**Every pair of rows that matches the `ON` condition gives one row, and a row without a partner is dropped.**

`JOIN` on its own is short for `INNER JOIN`. Do the pairing by hand:

| Expense | `category_id` | Category found | Result |
| --- | --- | --- | --- |
| Morning coffee | 1 | Ăn uống (food and drink) | One row |
| Electricity | 3 | Nhà ở (housing) | One row |
| Wedding gift | Empty | None | No row |
| Parking pass | 2 | Đi lại (transport) | One row |

Food and drink has five expenses, so its name appears in five rows. A category with no expenses does not appear. Keeping rows without a partner takes a `LEFT JOIN`, the next lesson. The two original tables are unchanged.

PostgreSQL does not usually search all of `category` for each expense. One common method is to read `category` once into a hash table (what a `HashMap` is inside) by `id`, then look each expense up directly. Every method gives the same rows.

## Wrong ON conditions and the ambiguous column error

**If the `ON` condition has the wrong meaning, the query still runs and gives wrong results, with no error.**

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

The rent is filed under food, because this query compares the expense's own `id` with the category's `id`, when it should compare `category_id`. Both columns are numbers, so PostgreSQL reports nothing.

The petrol, "Đổ xăng", is in the right category only by coincidence. After writing a `JOIN`, check a few rows whose answer you know for certain.

PostgreSQL does report an error when it is unclear which table a column belongs to:

```sql fails
SELECT id, note, name
FROM expense
JOIN category ON category.id = expense.category_id;
```

```output
ERROR:  column reference "id" is ambiguous
```

`ambiguous` means it can be read in two ways: both tables have an `id`. Once tables are joined, put the table name or alias in front of every column, as in `e.id` and `c.name`. Then your query still works if the other table later gains a column with the same name.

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
