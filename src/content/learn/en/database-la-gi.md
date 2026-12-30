---
title: What a database is
goal: See why data needs a program of its own to look after it, and read that data with SELECT.
minutes: 14
---

Lan and An share a flat and one expense tracker file. One evening both their apps read the file at almost the same time, Lan adds the rice and saves, and a few seconds later An adds the water bill and saves too. An's save overwrites the whole file, and the rice is gone.

## PostgreSQL is the program that manages the database

**A separate program keeps the data, and any app that needs to read or write sends it a request.**

Data organised like this is called a database. The program that manages it is a database management system, and in this course that is PostgreSQL.

```mermaid
flowchart LR
    A["App on An's computer"] -->|"SQL"| P["PostgreSQL"]
    B["App on Bình's computer"] -->|"SQL"| P
    P -->|"reads, writes"| D[("Files on disk")]
```

| What happens | Apps write the file | PostgreSQL |
| --- | --- | --- |
| Two people save at once | The later save overwrites the earlier one | Puts them in order, adds both rows |
| A search in 100,000 lines | Reads from top to bottom | Searches quickly, see the lesson on indexes |
| The power fails during a write | Half the file may be left | Data stays intact, see the lesson on transactions |

PostgreSQL still keeps everything in files on disk, but it is the only program that reads and writes them.

## SELECT reads data from a table

**`SELECT` lists the columns you want, and `FROM` names the table.**

Requests to PostgreSQL are written in SQL, a language for working with databases. This one reads the whole `category` table, which holds the spending categories:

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

The categories are in Vietnamese: food and drink, transport, housing, entertainment and health. Data lives in tables. Here each row is one category, and each column is one piece of information.

The `expense` table holds the expenses, with amounts in đồng, like a `List<Expense>` in Java. This time ask for just two columns:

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

| In the statement | Meaning |
| --- | --- |
| `*` | Every column |
| `AS item` | Changes the name in the result, the column in the table is still `note` |
| `;` | Ends the statement |

One row has an empty `item` because nobody wrote a note for it. `SELECT` works in lower case too; capitals make it stand apart from table and column names.

Type an extra `s` in the column name `note`:

```sql fails
SELECT notes, amount
FROM expense;
```

```output
ERROR:  column "notes" does not exist
HINT:  Perhaps you meant to reference the column "expense.note".
```

`ERROR` says there is no such column, and `HINT` suggests the one you may have meant. Read an error message to its last line.

The next mistake is harder to spot, because PostgreSQL reports nothing:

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

In SQL, anything in single quotes is a piece of text, like `"name"` in Java, so it is repeated for all five rows. To get the value of the column, drop the quotes: `SELECT name`.

## PostgreSQL handles a SELECT in four steps

**You only say what data you want, and PostgreSQL decides how to find and read it.**

1. Check the syntax, and that the table and columns exist. `notes` was stopped here, before a single row was read.
2. Choose between reading the whole table and using an index, a structure that helps find the needed rows quickly, like the index of a book.
3. Read the data, always a whole page of 8 KB at a time. Pages in frequent use stay in memory to save another trip to the disk.
4. Send the resulting rows back, then wait for the next query.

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
