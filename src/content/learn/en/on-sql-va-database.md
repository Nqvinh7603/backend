---
title: Reviewing SQL and databases
goal: Answer eight common SQL and database questions from four ideas you have already tried out.
minutes: 30
---

You have written `JOIN`s, created indexes and opened transactions. Under questioning, it is easy to remember the names and forget the reasons. This lesson gathers them into four ideas.

## In plain words

The questions here revolve around four things a database does: the **order** in which it runs a query, the **rules** it keeps for you, how it **finds things fast**, and how it keeps unfinished work from **damaging** the data.

Review as in the last lesson: cover the answer, say yours aloud, compare.

## Try it

One query, four interview questions. The task: since 10 December, which categories have fewer than two expenses, and how much was spent?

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

The names are entertainment, housing and health. Try to explain each line before you read on.

- `LEFT JOIN` keeps categories that have no expense at all.
- With the date condition in `WHERE`, those categories would disappear, because their date is NULL.
- The number of expenses exists only after grouping, so it has to be filtered in `HAVING`.
- `count(*)` counts rows, so an empty category would still give 1. `count(e.id)` skips NULL and gives 0.

## Inside the machine

### Idea 1: it does not run in the order you write it

```text
FROM, JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

**How does `WHERE` differ from `HAVING`?** `WHERE` filters rows before grouping, `HAVING` filters groups afterwards. ([GROUP BY](https://steelreed.com/en/learn/gom-nhom-group-by/))

**With a `LEFT JOIN`, does it matter whether a condition is in `ON` or `WHERE`?** Yes. `ON` is checked while joining, and a left row without a match stays. `WHERE` runs after the join and throws that row away. ([LEFT JOIN and NULL](https://steelreed.com/en/learn/left-join-va-null/))

### Idea 2: the database keeps the rules for you

**Why split data into several tables?** So that each fact is in one place. The category name lives in `category`, so renaming it changes one row. ([Designing tables](https://steelreed.com/en/learn/thiet-ke-bang/))

**Java already checks, so why foreign keys and `UNIQUE`?** Another request can slip in between Java's check and the write. Only the database sees every write, so that is where a rule really holds. ([Creating tables](https://steelreed.com/en/learn/tao-bang/))

### Idea 3: an index is a sorted copy

**How does an index speed things up, and at what price?** The values are already sorted in a tree, so a few pages lead to the row. In return, every write has to update the index too, and it takes disk space. ([Indexes](https://steelreed.com/en/learn/index/))

**There is an index, yet the whole table is read. Why?** The table is small, the query wants too many rows, or the column is wrapped in a function such as `lower(note)`. Run `EXPLAIN` to find out.

### Idea 4: all of it happens, or none of it

**What are transactions and ACID?** A transaction makes several statements one action. ACID is four promises: all or nothing, declared rules still hold, nobody sees unfinished work, and what is committed stays. ([Transactions](https://steelreed.com/en/learn/transaction/))

**What if two people take money from one wallet at the same time?** If you read the balance into Java, calculate and write it back, one withdrawal can be overwritten. Let the database calculate in one statement: `UPDATE … SET balance = balance - 200000 WHERE … AND balance >= 200000`. The second person waits for the lock and is then checked against the new balance.

## Common mistakes

**"It's slow, so add an index."** Start by measuring: which query is slow, and what does `EXPLAIN` say? An index does not cure 100 small queries.

**Thinking a transaction alone stops two people from overwriting each other.** At PostgreSQL's default level, both transactions can still read the old balance. Use an `UPDATE` with a condition, or lock the row when you read it.

## Your turn

1. Cover the answers and say all eight.
2. Open [SQL practice](https://steelreed.com/en/practice/sql/) and choose three exercises on `JOIN` and `GROUP BY`. Talk while you write: "I start from this table, join that one, filter, then group".
3. Take a real query from the expense tracker's log, replace each `?` with a value, run `EXPLAIN` and explain every line.
4. Do more in [SQL](https://steelreed.com/en/interview/sql-queries/), [Data modeling](https://steelreed.com/en/interview/data-modeling/) and [Transactions](https://steelreed.com/en/interview/transactions/).

You are done when you can explain the first query of this lesson without looking at the notes.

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
