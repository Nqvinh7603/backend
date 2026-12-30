---
title: "Databases: the library exercise, fixing the brief and reviewing the schema before querying"
description: "The library exercise asks which books haven't been returned, and its schema has no return date. We fix the brief before coding, then turn \"one copy, one borrower\" into a database constraint that still lets the book go out again next week."
date: 2026-11-17
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [schema-design, partial-unique-index, check-constraint, sargable, semi-join]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · **4. Library exercise** · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

:::summary
Read each sentence of the brief and ask two things: which column answers it, and what in the database enforces it. "One copy, one borrower" means at most one open loan per copy, so `UNIQUE(book_id)` is wrong, and a check in Java fails when two people click at the same moment. MySQL can do it with a generated column and a `UNIQUE`.
:::

::::sheet
### Check the library schema before coding
Before coding, check that the tables have the columns to answer each sentence of the brief.

- There is no return date, so add `returned_at`, NULL while the book is out
- The loan date and due date must be `NOT NULL`
- A penalty can't be negative, so add `CHECK (penalty >= 0)`
- Ask whether "delete a book" means really delete it or hide it

### Partial unique index for open loans
Each copy may have at most one unreturned loan. A **partial unique index** enforces this by checking duplicates only among rows that match a condition.

| Approach | Result |
| --- | --- |
| `UNIQUE(book_id)` | Wrong, each copy can be lent only once |
| MySQL | Generated column that is NULL once returned, with `UNIQUE` |
| PostgreSQL | `UNIQUE ... WHERE returned_at IS NULL` |

### A unique index stops two loans at the same moment
When two librarians click "lend" together, a check in Java lets both through, which is a **race condition**. A unique index in the database stops the second one.

```mermaid
flowchart TD
  A["Librarian 1: lend B0001"] --> C["INSERT loan"]
  B["Librarian 2: lend B0001"] --> C
  C --> D{"uq_loan_one_open_per_book"}
  D -->|"first"| E["Insert succeeds"]
  D -->|"second"| F["ERROR 1062 Duplicate entry"]
```

### Common mistakes when querying loans
Watch out for NULLs, counts of 0, indexes and dates.

| Mistake | Correct way |
| --- | --- |
| Members with 0 loans disappear | `LEFT JOIN` + `COUNT(right-table column)` |
| `JOIN` repeats rows | Filter "at least one" with `EXISTS` |
| `DATEDIFF(column)` can't use the index | Compare the bare column with a precomputed value |
| `DATE(date_out) = CURRENT_DATE` | From the start of today to before tomorrow, library time |

### Idempotent returns with a conditional UPDATE
The UPDATE writes only while the loan is open, so repeated calls give the same result. This is called **idempotent**.

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty = GREATEST(
      DATEDIFF(NOW(), due_date), 0) * 0.500
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

### Remember
- You still need database constraints after checking in Java.
- Queries for overdue loans always include `returned_at IS NULL`.
- `WHERE` filters rows before grouping, `HAVING` filters groups afterwards.
- Card numbers can change, so use a `BIGINT` primary key and `UNIQUE (card_no)`.
### Interview points
- Why is `UNIQUE(book_id)` wrong? → A returned book can never be lent again.
- Java already checks, so why add a constraint? → Two requests at the same moment both pass the check.
- How do you make returns idempotent? → Use `UPDATE ... WHERE returned_at IS NULL` and check the row count.
### Common mistakes
- `DELETE` on a book with loans gives a foreign key error, so use a soft delete.
- `ORDER BY price LIMIT 1` misses other books with the same price.
- Wrapping a column in a function in `WHERE`, so the index can't be used.
::::

> The library lends books to members. A copy can only be borrowed by one person. Late returns are fined per day. Print the list of unreturned books.

This practice brief comes with a table diagram. Hand it all to an AI and a minute later you have the DDL and thirty queries. Before you do that, compare each sentence of the brief with the diagram.

## Without a return date, the schema can't list unreturned books

**For each sentence of the brief, find the column that answers it. If the column is missing, no query can help.**

| Problem in the diagram | Fix |
| --- | --- |
| No return date | Add `returned_at`, NULL while the book is out |
| The due date allows NULL, and such a loan is never overdue | Both dates `NOT NULL` |
| The penalty can go negative | `CHECK (penalty >= 0)` |
| Books and loans are drawn as 1-1 | One copy has many loans over the years |
| "Delete a book" could mean really delete or hide | Ask whoever wrote the brief, because really deleting a borrowed book loses the history |

## UNIQUE(book_id) and a check in Java both fall short

**"One borrower per copy" means at any given moment, so each copy may have at most one open loan.**

```mermaid
flowchart LR
  R["Rule: one copy,<br/>one borrower"] --> W["UNIQUE(book_id)<br/>can never be borrowed again"]
  R --> J["check in Java<br/>race slips through in 40 ms"]
  R --> P["at most one open loan<br/>constraint in the DB"]
```

| Approach | Why it fails |
| --- | --- |
| `UNIQUE(book_id)` | It counts every loan there has ever been, so a returned book can't be borrowed again |
| Look for an open loan in Java, insert if none | Two librarians click 40 ms apart, both find nothing, and there are two open loans |

Tests often miss a step: borrow, return, borrow again.

## A partial unique index applies only to open loans

**Put the constraint in the database, for unreturned loans only: a partial unique index in PostgreSQL, a generated column with `UNIQUE` in MySQL.**

```sql
-- MySQL: a generated column that only has a value while the loan is open
CREATE TABLE loan (
  invoice_no   INT AUTO_INCREMENT PRIMARY KEY,
  book_id      VARCHAR(5) NOT NULL,
  date_out     DATETIME   NOT NULL,
  due_date     DATETIME   NOT NULL,
  returned_at  DATETIME   NULL,
  penalty      DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (penalty >= 0),
  open_book_id VARCHAR(5) AS (CASE WHEN returned_at IS NULL THEN book_id END) STORED,
  CONSTRAINT uq_loan_one_open_per_book UNIQUE (open_book_id),
  CONSTRAINT chk_loan_dates CHECK (date_out < due_date)
);
-- PostgreSQL: CREATE UNIQUE INDEX ON loan (book_id) WHERE returned_at IS NULL;
```

- While a loan is open, `open_book_id` equals the book's code; once returned, it becomes NULL. `UNIQUE` allows many NULLs, so a copy can have any number of returned loans.
- The second librarian gets error 1062, which Spring turns into a `DuplicateKeyException`. Catch it and answer "this book is on loan" instead of a 500.
- The check in Java can stay, to tell the user early.

A real table also needs foreign keys to the book, the member and the staff member. The code on a book's label will change one day, so use a separate id as the primary key and keep the code in a `UNIQUE` column.

## Three mistakes to check for when querying loans

**Loan queries usually go wrong in three places: counting returned loans, losing members who never borrowed, and using the wrong time zone.**

| Question | What it needs |
| --- | --- |
| Overdue books | `returned_at IS NULL`, or books returned last year still count |
| Each member with their number of loans | `LEFT JOIN` and count a column of the loan table, so people who never borrowed show 0 |
| Today's loans | Compare `date_out` from the start of today to the start of tomorrow, in the library's time zone |

The reasons are in [the post on JOIN and GROUP BY](https://steelreed.com/en/posts/bai-tap-sql-join-group-by/).

Test data should have five people: returned on time, returned late, overdue now, borrowed today, and never borrowed.

## Exercises

### Exercise 1: The return command runs twice

Member M0002 complains: loan 1003 was returned last week, on its due date, and now it shows a penalty of 3.0 and today as the return date. The log has two "return" commands for this loan; the second came from a job that replays the queue, 6 days after the first. The code loads the loan into Java, sets `returnedAt` and `penalty` (0.5 per day late), and saves. What happened, what do you do right now, and how do you fix the code?

::::deep[Solution 1]
The second command loaded the loan, never asked whether it was already closed, and overwrote the real return date with today. Six days late at 0.5 a day makes 3.0.

Right now: stop the replay job, correct loan 1003 from the first log line, then look for other loans that also have two return commands.

Fix the code with one statement that only touches an open loan:

```sql
UPDATE loan SET returned_at = NOW(),
       penalty = GREATEST(DATEDIFF(NOW(), due_date), 0) * 0.5
WHERE invoice_no = ? AND returned_at IS NULL;
```

The first run changes 1 row, a later one 0 rows, and the application answers "this loan has already been returned". However many times you call it, the result is the same as calling it once; that property is called idempotent. The test is very short: return the book twice, and the return date and penalty don't change after the second call.
::::

## Useful phrases for interviews

- "The requirement is ambiguous here, so I'd confirm with the product owner whether 'delete' means a hard or a soft delete."
- "I'd enforce that invariant with a partial unique index rather than relying on a check in the service layer."
- "Before writing any SQL, I check whether the model can actually answer the business questions; here it couldn't tell returned books from open loans."
- "MySQL has no partial indexes, so I emulate one with a generated column and a unique key, since unique indexes allow multiple NULLs."
- "I'd use `EXISTS` here because it's a semi-join, so it won't duplicate rows the way a plain join would."
- "Wrapping the column in a function makes the predicate non-sargable, so I compare the bare column against a precomputed boundary."
- "I compute 'today' in the application using the business time zone and pass the boundaries in as parameters."
- "The return is a conditional update guarded by `returned_at IS NULL`, so a double click is harmless: the second call updates zero rows."
- "I'd prefer a surrogate primary key and keep the card number as a unique business key, because card numbers can change."
