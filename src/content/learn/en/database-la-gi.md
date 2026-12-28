---
title: What a database is
goal: See why data needs a program of its own to look after it, and read that data with SELECT.
minutes: 14
---

Lan and An share a flat, so they keep their spending in one expense tracker file. One evening both open the app at almost the same time. Lan's app reads the file, and so does An's. Lan adds the rice and saves. A few seconds later An adds the water bill and saves too. An's save overwrites the whole file, and the rice is gone.

Keep using that file and two more problems turn up. With 100,000 lines, finding one expense means reading from the top. And if the power fails while the file is being written, you may be left with half of it.

## Put one program in charge of the data

The way out is to stop apps from opening the file themselves. You hand the data to a separate program, and anybody who needs something sends it a request. An organised store of data like this is called a database, and the program you will learn to work with is PostgreSQL.

```mermaid
flowchart LR
    A["App on An's computer"] -->|"SQL"| P["PostgreSQL"]
    B["App on Bình's computer"] -->|"SQL"| P
    P -->|"reads, writes"| D[("Files on disk")]
```

It works like a librarian. You may not walk into the stacks; you hand a slip across the desk. Because every slip crosses the same desk, nobody messes up anybody else's work, and the librarian knows faster ways to find a book than walking along every shelf.

Underneath, PostgreSQL still keeps everything in files on disk. The difference is that it alone may touch them. Lan and An each send a request to add one row, it adds both, and nobody overwrites anybody. It can deal with slow searches and power cuts as well. You will see how in the lessons on indexes and transactions.

## Ask it with SELECT

The slips are written in a language of their own, SQL. The sample expense tracker has a table of spending categories named `category`. Here is all of it:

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

The sample data is in Vietnamese: the five categories are food and drink, transport, housing, entertainment and health.

Data lives in tables like this one. Each row is one category, and each column is one piece of information about it. `*` means every column, `FROM` says which table to read, and `;` ends the statement.

The second table, `expense`, holds the expenses, with amounts in đồng. You can picture it as a `List<Expense>` in Java. It has more columns, so this time ask for just two, separated by a comma:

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

`AS item` changes the name shown in the result; the column in the table is still called `note`. One row has nothing under `item`, because nobody wrote a note for that 45,000 đồng.

`SELECT` works in capitals or lower case. People tend to use capitals so that SQL's own words stand apart from the names of tables and columns.

The column is called `note`. Type an extra `s`:

```sql fails
SELECT notes, amount
FROM expense;
```

```output
ERROR:  column "notes" does not exist
HINT:  Perhaps you meant to reference the column "expense.note".
```

The `ERROR` line says there is no such column, and the `HINT` line even guesses the one you meant. Read messages to the last line.

The next mistake is harder to spot, because the machine says nothing:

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

In SQL, anything in single quotes is a piece of text, like `"name"` in Java. You asked for that text once per row, the table has five rows, so you got it five times. Column names are written bare: `SELECT name`.

## From the query to the rows

Notice that you only said what you wanted. You never said where to look or in what order to read. PostgreSQL works that out. When a `SELECT` arrives, it goes through these steps:

1. Check that the syntax is right and that the table and columns exist. `notes` was stopped here, before a single row was read.
2. Pick a route: read the whole table, or look things up in a ready-made index.
3. Read the data. A table is split into pages of 8 KB, and a read always fetches a whole page. Pages in frequent use stay in memory to save another trip to the disk.
4. Send the resulting rows back.

Then it waits for the next query. Unlike the programs you have written so far, it does not finish and exit.

## Your turn

You do not have to install anything yet. The [SQL practice](https://steelreed.com/en/practice/sql/) page runs PostgreSQL right in your browser, with the database of a shop: it has tables such as `products` and `orders`, and no `expense`.

First exercise: get the name and price of every product, renaming one column with `AS`.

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
