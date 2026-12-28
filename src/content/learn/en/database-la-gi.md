---
title: What a database is
goal: See why data needs a program of its own to look after it, and read that data with SELECT.
minutes: 14
---

Lan and An share a flat, so they keep their spending in one expense tracker file. One evening both open the app at almost the same time. Lan's app reads the file, and so does An's. Lan adds the rice and saves. A few seconds later An adds the water bill and saves too. An's save overwrites the whole file, and the rice is gone.

Storing data in a file has two more problems. With 100,000 lines, finding one expense means reading from the top. And if the power fails while the file is being written, you may be left with half of it.

## PostgreSQL is the program that manages the database

The solution is to stop apps from opening the file themselves. A separate program keeps the data, and any app that needs to read or write sends it a request. Data organised and managed like this is called a database. The program that manages it is a database management system, and the one you will learn in this course is PostgreSQL.

```mermaid
flowchart LR
    A["App on An's computer"] -->|"SQL"| P["PostgreSQL"]
    B["App on Bình's computer"] -->|"SQL"| P
    P -->|"reads, writes"| D[("Files on disk")]
```

PostgreSQL still keeps everything in files on disk, but it is the only program that reads and writes them. Because every request goes through PostgreSQL, it can put requests that arrive together in order. Lan and An each send a request to add one row, PostgreSQL adds both rows, and nobody overwrites anybody.

PostgreSQL also has ways to search a large table quickly and to keep data intact through a power cut. You will learn those in the lessons on indexes and transactions.

## SELECT reads data from a table

Requests to PostgreSQL are written in SQL, a language for working with databases. The SQL statement that reads data is `SELECT`. The sample database of the expense tracker has a table named `category` with the spending categories. This statement reads the whole table:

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

The `ERROR` line says there is no such column, and the `HINT` line suggests the one you may have meant. When you get an error, read the message to its last line.

The next mistake is harder to spot, because PostgreSQL reports no error:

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

In SQL, anything in single quotes is a piece of text, like `"name"` in Java. You asked for that text once per row, the table has five rows, so you got it five times. To get the value of a column, write its name without quotes: `SELECT name`.

## PostgreSQL handles a SELECT in four steps

In a `SELECT` you only say what data you want. PostgreSQL decides how to find and read it. When a `SELECT` arrives, it goes through these steps:

1. Check that the syntax is right and that the table and columns exist. `notes` was stopped here, before a single row was read.
2. Choose how to read: go through the whole table, or use an index. An index is a structure that helps find the needed rows quickly, like the index of a book.
3. Read the data. A table is split into pages of 8 KB, and a read always fetches a whole page. Pages in frequent use stay in memory to save another trip to the disk.
4. Send the resulting rows back.

After sending the result, PostgreSQL keeps running and waits for the next query.
## Your turn

You do not have to install anything yet. The [SQL practice](https://steelreed.com/en/practice/sql/) page runs PostgreSQL right in your browser, with the database of a shop: it has tables such as `products` and `orders`, and no `expense`.

First exercise: get the name and price of every product, renaming one column with `AS`.

## Check yourself

::::deep[PostgreSQL also stores its data in files. So how is that different from the expense tracker's file?]
Only PostgreSQL reads and writes those files, and every change has to go through it. That lets it put many writers in order. With the expense tracker's file, whoever saves last erases what the other person saved.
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
