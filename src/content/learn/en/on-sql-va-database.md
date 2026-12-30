---
title: Reviewing SQL and databases
goal: Answer eight common SQL and database questions from four ideas you have already tried out.
minutes: 30
---

The interviewer asks you to write a SQL query: "Since 10 December, which categories have fewer than two expenses, and how much was spent? Include the ones with nothing at all." The hard part is explaining why while you write.

## A query with LEFT JOIN, GROUP BY and HAVING

**`LEFT JOIN` keeps categories with no expenses as long as the date condition is in `ON`. Filtering by count needs `HAVING`.**

```sql run
SELECT c.name, count(e.id) AS times, coalesce(sum(e.amount), 0) AS total
FROM category c
LEFT JOIN expense e ON e.category_id = c.id AND e.spent_on >= '2026-12-10'
GROUP BY c.id, c.name
HAVING count(e.id) < 2
ORDER BY total DESC, c.name;
```

```output
   name   | times | total
----------+-------+--------
 Giải trí |     1 | 250000
 Nhà ở    |     0 |      0
 Sức khoẻ |     0 |      0
```

The three names are entertainment, housing and health. Cover the text below and explain each line yourself first.

- Move the date condition down to `WHERE` and the empty categories are removed, because their date is NULL (no value).
- `count(e.id)` counts only rows that have an expense. `count(*)` counts every row and gives an empty category 1.
- `coalesce` turns a NULL total into 0.

Interviewers also like to ask how `WHERE` differs from `HAVING` and from `ON`. The answer is in the processing order:

```text
FROM, JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

`ON` is checked while joining, `WHERE` filters rows after the join, `HAVING` filters groups after the grouping. To review: [GROUP BY](https://steelreed.com/en/learn/gom-nhom-group-by/), [LEFT JOIN and NULL](https://steelreed.com/en/learn/left-join-va-null/).

## Questions on table design, foreign keys and indexes

**A constraint in the database is always checked, while an index speeds up reading but adds work to every write.**

| Question | Answer |
| --- | --- |
| Why are categories in a table of their own? | Each name is stored in one place, and renaming changes one row. ([Designing tables](https://steelreed.com/en/learn/thiet-ke-bang/)) |
| Java already checks, so why foreign keys and `UNIQUE`? | Another request may write between Java's check and your write. ([Creating tables](https://steelreed.com/en/learn/tao-bang/)) |
| How does an index make a query faster? | The values are sorted in a tree (a B-tree), so only a few blocks of data are read. In return, the index takes disk space. ([Indexes](https://steelreed.com/en/learn/index/)) |
| There is an index, so why read the whole table? | The table may be small, the query may want too many rows, or the column may be wrapped in a function such as `lower(note)`. Run `EXPLAIN` to find out. |

When you hear "this page is slow", do not answer "add an index" straight away. If the page runs 100 small queries, an index will not solve it.

## Questions on transactions and two users updating one row

**A transaction does everything or nothing, but on its own it does not stop two people from overwriting each other's balance.**

| ACID | Meaning |
| --- | --- |
| Atomicity | All or nothing |
| Consistency | The declared constraints hold |
| Isolation | Transactions do not see each other's unfinished work |
| Durability | What is committed is not lost |

What if two people take money from one wallet at once? At PostgreSQL's default level (Read Committed), both transactions can still read the old balance. If Java calculates and writes it back, one withdrawal can be overwritten, which is called a lost update.

- The fix: let the database calculate in one statement, `UPDATE … SET balance = balance - 200000 WHERE … AND balance >= 200000`. The later transaction waits, then its `WHERE` is checked again with the new balance.
- Another way: lock the row when you read it, with `SELECT … FOR UPDATE`.

To review: [Transactions](https://steelreed.com/en/learn/transaction/).

## Your turn

1. Write the first query of this lesson on paper without looking, giving the reason for each line as you go.
2. Open [SQL practice](https://steelreed.com/en/practice/sql/) and choose three exercises on `JOIN` and `GROUP BY`. Do them aloud: "I start from this table, join that one, filter, then group".
3. Take a real query from the expense tracker's log, replace each `?` with a value, run `EXPLAIN` and explain every line.
4. Do more in [SQL](https://steelreed.com/en/interview/sql-queries/), [Data modeling](https://steelreed.com/en/interview/data-modeling/) and [Transactions](https://steelreed.com/en/interview/transactions/).

## Check yourself

::::deep[Change `count(e.id)` to `count(*)` in both places of the first query. What happens to the result?]
The same three categories, because 1 is still less than 2. But the two empty ones now claim 1 expense instead of 0.
::::

::::deep[You ran a `DELETE` without `WHERE` on the server. Can you save the data?]
If you have not committed, `ROLLBACK`. If you have, you must restore from a backup.
::::

::::deep[Why does the user's email need `UNIQUE` when the sign-up code already checks whether it exists?]
If two sign-ups with the same email arrive together, both checks say "not there yet". `UNIQUE` makes the database reject the second write.
::::

## When an interviewer asks

:::interview[The expense list takes 5 seconds to open. What do you do?]{level=junior}
**I measure first: how many SQL queries does one page load run, and which one takes longest?**

Many similar queries point to N+1, so I fetch the data in one query. If one query is slow I read its `EXPLAIN`; the filtered column may need an index. If it loads every row, I add pagination. After the fix I measure again in the same way.
:::
