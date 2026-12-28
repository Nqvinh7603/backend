---
title: "Review sheet: SQL and Git"
goal: Go over the whole stage in ten minutes and find what is still missing.
minutes: 12
kind: sheet
---

Cover the right-hand column, look at the left one and explain each row aloud. If you can explain it, move on; if you do not remember it, open that lesson and reread it. The whole sheet takes about ten minutes.

## SQL summary, one sentence for each term

| Term | Summary |
| --- | --- |
| [SELECT](https://steelreed.com/en/learn/database-la-gi/) | The statement that reads data. You write what you want and PostgreSQL chooses how to get it. |
| [WHERE, ORDER BY, LIMIT](https://steelreed.com/en/learn/loc-va-sap-xep/) | Filter rows, sort them, limit how many. Without `ORDER BY` the order of the rows is not guaranteed. |
| [Constraints](https://steelreed.com/en/learn/tao-bang/) | `NOT NULL`, `CHECK`, `UNIQUE`: the database refuses bad data even when your code forgot to check. |
| [INSERT, UPDATE, DELETE](https://steelreed.com/en/learn/them-sua-xoa/) | Add, change, remove. Changing and removing always come with a `WHERE`. |
| [JOIN](https://steelreed.com/en/learn/noi-bang-join/) | Combines rows of two tables by a condition. |
| [LEFT JOIN](https://steelreed.com/en/learn/left-join-va-null/) | Keeps every row of the left table and fills in NULL where there is no match. |
| [GROUP BY](https://steelreed.com/en/learn/gom-nhom-group-by/) | Puts rows with the same value into one group; each group gives one row of the result. |
| [Primary and foreign key](https://steelreed.com/en/learn/thiet-ke-bang/) | A primary key uniquely identifies a row. A foreign key points to a real row in another table. |
| [Index](https://steelreed.com/en/learn/index/) | A separate structure for finding rows without reading the whole table. In return, writing is a little slower. |
| [Transaction](https://steelreed.com/en/learn/transaction/) | Several statements as one unit: either all of them succeed, or none has any effect. |

In December, how much went to each category, including those with no spending? This query answers it; `COALESCE` turns a NULL total into 0:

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

Notice that the date condition sits in `ON`. Move it to `WHERE` and a category without spending, whose date is NULL, is removed, so the result is the same as with a plain `JOIN`.

## Git commands for everyday work

| You want to | Type |
| --- | --- |
| See what has changed | `git status`, then `git diff` |
| Save changes as a commit | `git add <file>`, then `git commit -m "…"` |
| See the saved commits | `git log --oneline` |
| Start something without touching `main` | `git switch -c branch-name` |
| Discard changes in a file before `git add` | `git restore <file>` (they cannot be recovered) |
| Send a branch to GitHub | `git push -u origin branch-name`, then open a pull request |
| Get what is new on GitHub | `git switch main`, then `git pull` |

## Common mistakes with SQL and Git

| You write | What happens | Do instead |
| --- | --- | --- |
| `UPDATE expense SET amount = 0;` | Every row becomes 0 | Run a `SELECT` with the same `WHERE` first, then the `UPDATE` |
| `note = NULL` | No rows at all | `note IS NULL` |
| Selecting a column that is not in `GROUP BY` | PostgreSQL refuses | Add it to `GROUP BY`, or use an aggregate function such as `SUM` or `MAX` on it |
| Committing a password and deleting it in the next commit | It is still in the history | Change the password now and list the file in `.gitignore` |
| Working directly on `main` | Finished and unfinished code get mixed | One branch for each job |

## Review questions on SQL and Git

::::deep[Why put categories in their own table instead of writing the name in every expense?]
The name is stored in one place, so renaming changes one row. If it is repeated, some rows easily end up with "Food" and others with "food", and `GROUP BY` counts them as two categories.
::::

::::deep[There is an index, yet PostgreSQL reads the whole table. Is that a bug?]
Not necessarily. For a small table, or a query that returns most of the rows, reading everything is faster than searching through the index. `EXPLAIN` shows which way PostgreSQL chose.
::::

::::deep[A money transfer is two `UPDATE`s. Why put them in one transaction?]
If the machine stops between them, money has left one account and reached none. Inside a transaction, neither statement takes effect until `COMMIT`.
::::

::::deep[How do `WHERE` and `HAVING` differ?]
`WHERE` filters rows before they are grouped. `HAVING` filters groups after the totals are known.
::::

::::deep[Two people changed the same line and Git reports a conflict. What is it telling you?]
Git sees two different changes in one place and cannot tell which is right. Read both, write the correct version, then commit.
::::

::::deep[What does `git pull` do?]
It fetches the new commits from the remote (the repository on GitHub), then merges them into the branch you are on.
::::

## Write a GROUP BY query and push to GitHub before the next stage

Move on when you can write "the total for each category in one month" without looking, and the code of your expense tracker is on GitHub. Right now the app still saves its data to a file. In the next stage your Java code will read and write data in PostgreSQL, and other people will reach the app through a web address.
