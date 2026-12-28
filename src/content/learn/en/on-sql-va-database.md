---
title: Reviewing SQL and databases
goal: Answer eight common SQL and database questions from four ideas you have already tried out.
minutes: 30
---

The interviewer hands you a pen and a request: "Since 10 December, which categories have fewer than two expenses, and how much was spent? Include the ones with nothing at all."

You have written harder queries than that. The hard part now is saying why while you write.

## Write it and explain each line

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

The three names are entertainment, housing and health. Cover what follows and explain the query yourself first.

`LEFT JOIN` keeps the categories that have no expense at all. The date condition sits in `ON`. Move it down to `WHERE` and the empty categories disappear, because their date is NULL. The number of expenses exists only after grouping, so it has to be filtered in `HAVING`. And it has to be `count(e.id)`, because `count(*)` counts rows and gives an empty category 1.

Two very common questions are packed in there. "How does `WHERE` differ from `HAVING`?" and "does it matter whether a condition is in `ON` or `WHERE`?" are both answered by the order in which things run:

```text
FROM, JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

`ON` is checked while joining, `WHERE` filters rows after the join, and `HAVING` filters groups after the grouping. ([GROUP BY](https://steelreed.com/en/learn/gom-nhom-group-by/), [LEFT JOIN and NULL](https://steelreed.com/en/learn/left-join-va-null/))

## Then they ask about the tables

Why are categories in a table of their own? So that each fact is in one place, and renaming a category changes one row. ([Designing tables](https://steelreed.com/en/learn/thiet-ke-bang/))

Java already checks, so why foreign keys and `UNIQUE`? Another request can slip in between Java's check and the write. Only the database sees every write, so that is where a rule really holds. ([Creating tables](https://steelreed.com/en/learn/tao-bang/))

How does an index speed things up? The values are already sorted in a tree, so a few pages lead to the row. In return, every write has to update the index too, and it takes disk space. ([Indexes](https://steelreed.com/en/learn/index/))

What if there is an index and the whole table is still read? The table may be small, the query may want too many rows, or the column may be wrapped in a function such as `lower(note)`. Run `EXPLAIN` to find out. Hearing "this page is slow" and answering "add an index" is too quick: if the page runs 100 small queries, an index will not cure it.

## Transactions often come last

Give the definition first: several statements become one action, and all of it happens or none of it does. ACID means all or nothing, declared rules still hold, nobody sees unfinished work, and what is committed stays. ([Transactions](https://steelreed.com/en/learn/transaction/))

Then they ask what happens when two people take money from one wallet at the same time. Many answer "put it in a transaction", and that is where they go wrong. At PostgreSQL's default level, both transactions can still read the old balance. Read it into Java, calculate and write it back, and one withdrawal can be overwritten.

Let the database calculate in one statement: `UPDATE … SET balance = balance - 200000 WHERE … AND balance >= 200000`. The second person waits for the lock and is then checked against the new balance. Another way is to lock the row when you read it.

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
If you have not committed, `ROLLBACK`. If you have, only a backup can help.
::::

::::deep[Why does the user's email need `UNIQUE` when the sign-up code already checks whether it exists?]
If two sign-ups with the same email arrive together, both checks say "not there yet". `UNIQUE` makes the database reject the second write.
::::

## When an interviewer asks

:::interview[The expense list takes 5 seconds to open. What do you do?]{level=junior}
**I measure first: how many SQL queries does one page load run, and which one takes longest?**

Many similar queries point to N+1, so I fetch the data in one query. If one query is slow I read its `EXPLAIN`; the filtered column may need an index. If it loads every row, I add pagination. After the fix I measure again in the same way.
:::
