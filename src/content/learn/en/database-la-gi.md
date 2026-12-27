---
title: What a database is
goal: See why data needs a program of its own to look after it, and read that data with SELECT.
minutes: 14
---

Your expense tracker saves to a file. With one user that is fine. Now two people open the app: both read the file, each adds a line and writes the whole file back, and whoever saves last wipes out the other's line. With 100,000 lines, finding one expense means reading from the top. And if the power fails while the file is being written, you may be left with half a file.

## In plain words

A **database** is an organised store of data, looked after by a program of its own. The one you will learn is **PostgreSQL**. Your code no longer opens the file; it sends requests to that program.

Think of a library where only the librarian may enter the stacks. You hand a request slip across the desk. The likeness is in two things: everyone goes through one desk, so nobody messes up anybody else's work, and the librarian knows faster ways to find a book than walking along every shelf.

The slip is written in **SQL**. You say **what you want**. How to get it is PostgreSQL's job.

Data lives in **tables**. The table `expense` is rather like a `List<Expense>` in Java: each **row** is one expense, each **column** is one piece of information, such as the date, the note or the amount.

## Try it

The sample expense tracker has two tables: `category` and `expense`. Start with the small one:

```sql run
SELECT * FROM category;
```

```output
 id |   name
----+----------
  1 | Ăn uống
  2 | Đi lại
  3 | Nhà ở
  4 | Giải trí
  5 | Sức khoẻ
```

The data is in Vietnamese. The five categories are food and drink, transport, housing, entertainment and health. Amounts are in đồng.

The `expense` table has more columns, so ask only for the two you want to see:

```sql run
SELECT note AS item, amount
FROM expense;
```

```output
        item         | amount
---------------------+---------
 Tiền phòng tháng 12 | 3200000
 Đổ xăng             |   80000
 Phở bò              |   50000
 Đi chợ cuối tuần    |  320000
 Vé xem phim         |   95000
 Cà phê sáng         |   35000
 Tiền điện           |  412000
 Mừng cưới           |  500000
 Gửi xe tháng 12     |  120000
                     |   45000
 Mua cà phê hạt      |  180000
 Hát karaoke         |  250000
 Vé xe về quê        |  280000
 Quà Giáng sinh      |  150000
```

| Part | Meaning |
| --- | --- |
| `SELECT note, amount` | The columns you want, separated by commas. `*` means every column. |
| `FROM expense` | The table to read. |
| `AS item` | The name shown in the result. The column in the table keeps its name. |
| `;` | The end of a statement. |

`SELECT` works in upper or lower case. Writing keywords in capitals is a habit that makes queries easier to read. One row has nothing under `item`: that expense has no note.

You do not have to install anything yet. The [SQL practice](https://steelreed.com/practice/sql/) page runs PostgreSQL right in your browser. The database there belongs to a shop, with tables such as `products` and `orders`. It has no `expense` table.

## Inside the machine

PostgreSQL is a program that keeps running and waits for SQL to arrive. It still keeps the data in files on disk, but it is the only one allowed to touch those files.

```mermaid
flowchart LR
    A["App on An's computer"] -->|"SQL"| P["PostgreSQL"]
    B["App on Bình's computer"] -->|"SQL"| P
    P -->|"reads, writes"| D[("Files on disk")]
```

When a `SELECT` arrives, it does four things:

1. Checks that the syntax is right and that the table and columns exist.
2. Picks a route: read the whole table, or look things up in a ready-made index.
3. Reads the data. A table is split into **pages** of 8 KB, and a read always fetches a whole page. Pages in frequent use stay in memory to save another trip to the disk.
4. Sends the resulting rows back.

Because every request goes through one place, the three problems from the start can be solved. When two people add expenses, each adds **one row**, and nobody overwrites the whole file. Fast searching comes from an index, which has its own lesson. A power cut is handled by a log, which you will meet in the Transactions lesson.

## Common mistakes

**A misspelled column.**

```sql fails
SELECT notes, amount
FROM expense;
```

```output
ERROR:  column "notes" does not exist
HINT:  Perhaps you meant to reference the column "expense.note".
```

PostgreSQL stopped at step 1 and has not read a single row. The `HINT` line guesses the name you meant, so read the message to the end.

**A column name in single quotes.** This runs, but the result is odd:

```sql run
SELECT 'name' AS category_name
FROM category;
```

```output
 category_name
---------------
 name
 name
 name
 name
 name
```

In SQL, anything in single quotes is **a piece of text**, like `"name"` in Java. You asked for that text once per row of the table, and you got it. Write column names bare: `SELECT name`.

## Your turn

Get the name and price of every product in the shop. You will need to rename one column with `AS`.

## Check yourself

::::deep[PostgreSQL also stores its data in files. So how is that different from the expense tracker's file?]
Only one program may touch those files, and every change has to go through it. That lets it put many writers in order, whereas with your file whoever saves last wins.
::::

::::deep[Why name the columns in your code instead of writing `SELECT *`?]
Only the data you use is sent back. And if the table gains a column later, your query still returns the same columns as before.
::::

::::deep[What happens if you `SELECT` from a table that does not exist?]
PostgreSQL reports `relation "…" does not exist` and returns no rows. `relation` is its word for a table here.
::::

## When an interviewer asks

:::interview[Why use a database instead of saving to a file?]{level=junior}
**A database already handles three things that are very hard to write yourself: many people writing at once, fast searches in large data, and no damage when the machine dies halfway.**

It also refuses data that breaks the rules you declare. A file is still a good fit for something one program uses and rarely changes, such as configuration.
:::
