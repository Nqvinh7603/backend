---
title: Reviewing SQL and databases
goal: Answer eight common SQL and database questions from four ideas you have already tried out.
minutes: 30
---

The interviewer asks you to write a SQL query: "Since 10 December, which categories have fewer than two expenses, and how much was spent? Include the ones with nothing at all."

You have written harder queries than that. The hard part in an interview is explaining why while you write.

## A query with LEFT JOIN, GROUP BY and HAVING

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

`LEFT JOIN` keeps the categories that have no expense at all. The date condition sits in `ON`. Move it down to `WHERE` and the empty categories are removed, because their date is NULL (no value). The number of expenses exists only after grouping, so it has to be filtered in `HAVING`. `count(e.id)` counts only rows that have an expense, while `count(*)` counts every row and gives an empty category 1. `coalesce` turns a NULL total into 0.

Two very common questions are "How does `WHERE` differ from `HAVING`?" and "does it matter whether a condition is in `ON` or `WHERE`?" Both depend on the order in which a `SELECT` is processed:

```text
FROM, JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

`ON` is checked while joining, `WHERE` filters rows after the join, and `HAVING` filters groups after the grouping. ([GROUP BY](https://steelreed.com/en/learn/gom-nhom-group-by/), [LEFT JOIN and NULL](https://steelreed.com/en/learn/left-join-va-null/))

## Questions on table design, foreign keys and indexes

Why are categories in a table of their own? So that each category name is stored in one place, and renaming a category changes one row. ([Designing tables](https://steelreed.com/en/learn/thiet-ke-bang/))

Java already checks the data, so why are foreign keys and `UNIQUE` still needed? Another request may write between Java's check and your write. Every write goes through the database, so a constraint there is always checked. ([Creating tables](https://steelreed.com/en/learn/tao-bang/))

How does an index make a query faster? It stores the values sorted in a tree (a B-tree), so the database reads only a few blocks of data to find the row. In return, every write has to update the index too, and it takes disk space. ([Indexes](https://steelreed.com/en/learn/index/))

Why might the database still read the whole table when there is an index? The table may be small, the query may want too many rows, or the column may be wrapped in a function such as `lower(note)`. Run `EXPLAIN` to see how PostgreSQL runs the query. When you hear "this page is slow", do not answer "add an index" straight away: if the page runs 100 small queries, an index will not solve it.

## Questions on transactions and two users updating one row

Give the definition first: a transaction groups several statements into one action, and either all of them succeed or none takes effect. ACID is Atomicity (all or nothing), Consistency (the declared constraints hold), Isolation (transactions do not see each other's unfinished work) and Durability (what is committed is not lost). ([Transactions](https://steelreed.com/en/learn/transaction/))

The next question is often what happens when two people take money from one wallet at the same time. Many answer "put it in a transaction", which is not enough. At PostgreSQL's default level (Read Committed), both transactions can still read the old balance. If Java reads the balance, calculates and writes it back, one withdrawal can be overwritten, which is called a lost update.

The fix is to let the database calculate in one statement: `UPDATE … SET balance = balance - 200000 WHERE … AND balance >= 200000`. The later transaction waits, then its `WHERE` is checked again with the new balance. Another way is to lock the row when you read it, with `SELECT … FOR UPDATE`.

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
