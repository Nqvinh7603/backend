---
title: "Review sheet: SQL and Git"
goal: Go over the whole stage in ten minutes and find what is still missing.
minutes: 12
kind: sheet
---

Cover the right-hand column, look at the left one and explain each row aloud. If it comes out smoothly, move on; if you get stuck, open that lesson and reread it. The whole sheet takes about ten minutes.

## SQL, one sentence each

| Thing | Remember |
| --- | --- |
| [SELECT](https://steelreed.com/en/learn/database-la-gi/) | Say what you want. How to get it is up to PostgreSQL. |
| [WHERE, ORDER BY, LIMIT](https://steelreed.com/en/learn/loc-va-sap-xep/) | Which rows, in what order, how many. Without `ORDER BY` no order is promised. |
| [Constraints](https://steelreed.com/en/learn/tao-bang/) | `NOT NULL`, `CHECK`, `UNIQUE`: the database refuses bad data even when your code forgot to check. |
| [INSERT, UPDATE, DELETE](https://steelreed.com/en/learn/them-sua-xoa/) | Add, change, remove. Changing and removing always come with a `WHERE`. |
| [JOIN](https://steelreed.com/en/learn/noi-bang-join/) | Puts rows of two tables together by a condition. |
| [LEFT JOIN](https://steelreed.com/en/learn/left-join-va-null/) | Keeps every row on the left and fills the gaps with NULL. |
| [GROUP BY](https://steelreed.com/en/learn/gom-nhom-group-by/) | Sorts rows into piles; each pile gives one row of the result. |
| [Primary and foreign key](https://steelreed.com/en/learn/thiet-ke-bang/) | A primary key identifies a row. A foreign key points to a real row in another table. |
| [Index](https://steelreed.com/en/learn/index/) | The index at the back of a book: finding is faster, writing a little slower. |
| [Transaction](https://steelreed.com/en/learn/transaction/) | Several statements as one job: all of it is done, or none of it. |

In December, how much went to each category, including those with no spending? Answering that takes nearly everything in the table:

```sql run
SELECT c.name, COALESCE(SUM(e.amount), 0) AS total
FROM category c
LEFT JOIN expense e
       ON e.category_id = c.id
      AND e.spent_on >= '2026-12-01'
      AND e.spent_on <  '2027-01-01'
GROUP BY c.id, c.name
ORDER BY total DESC;
```

```output
   name   |  total
----------+---------
 Nhà ở    | 3612000
 Ăn uống  |  630000
 Đi lại   |  480000
 Giải trí |  345000
 Sức khoẻ |       0
```

Notice that the date condition sits in `ON`. Move it to `WHERE` and a category without spending, whose date is NULL, is thrown out, so the `LEFT JOIN` would be for nothing.

## Git, one job one command

| You want to | Type |
| --- | --- |
| See what has changed | `git status`, then `git diff` |
| Save a point in history | `git add <file>`, then `git commit -m "…"` |
| See the saved points | `git log --oneline` |
| Start something without touching `main` | `git switch -c branch-name` |
| Throw away unsaved changes in a file | `git restore <file>` (gone for good) |
| Send a branch to GitHub | `git push -u origin branch-name`, then open a pull request |
| Get what is new on GitHub | `git switch main`, then `git pull` |

## Easy to mix up

| You write | What happens | Do instead |
| --- | --- | --- |
| `UPDATE expense SET amount = 0;` | Every row becomes 0 | Run a `SELECT` with the same `WHERE` first, then the `UPDATE` |
| `note = NULL` | No rows at all | `note IS NULL` |
| Selecting a column that is not in `GROUP BY` | PostgreSQL refuses | Add it to `GROUP BY`, or aggregate it |
| Committing a password and deleting it in the next commit | It is still in the history | Change the password now and list the file in `.gitignore` |
| Working directly on `main` | Finished and unfinished work get mixed | One branch for each job |

## Ask yourself

::::deep[Why put categories in their own table instead of writing the name in every expense?]
The name lives in one place, so renaming changes one row. Repeated names drift apart, "Food" here and "food" there, and the total splits in two.
::::

::::deep[There is an index, yet PostgreSQL reads the whole table. Is that a bug?]
Not necessarily. For a small table, or a query that returns most of the rows, reading everything is cheaper than going through the index. `EXPLAIN` shows what it chose.
::::

::::deep[A money transfer is two `UPDATE`s. Why put them in one transaction?]
If the machine stops between them, money has left one account and reached none. Inside a transaction, neither counts until `COMMIT`.
::::

::::deep[How do `WHERE` and `HAVING` differ?]
`WHERE` filters rows before they are grouped. `HAVING` filters groups after the totals are known.
::::

::::deep[Two people changed the same line and Git reports a conflict. What is it telling you?]
It sees two different changes in one place and cannot tell which is right. Read both, write the correct version, then commit.
::::

::::deep[What does `git pull` do?]
It fetches the new commits from the remote, then merges them into the branch you are on.
::::

## When to move on

When you can write "the total for each category in one month" without looking, and your expense tracker is on GitHub. Right now it still saves to a file. In the next stage your Java code will talk to PostgreSQL by itself, and other people will reach it through a web address.
