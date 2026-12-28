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
### Fix the brief before coding
A library has members, staff, publishers, books and **loans**. Before coding, check that the model can answer the business questions.

- No return date: add `returned_at` (NULL means not returned)
- Loan date and due date must be `NOT NULL`
- `CHECK (penalty >= 0)` is missing though required
- Vague wording ("delete", "not late"): ask, don't guess

### One book, one open loan
"A book is borrowed by one member" means at most **one open loan**, not one loan ever. You need a **partial unique index**: uniqueness only over rows matching a condition.

| Approach | Result |
| --- | --- |
| `UNIQUE(book_id)` | Wrong: each book lent only once |
| MySQL | Generated column, NULL once returned, + `UNIQUE` |
| PostgreSQL | `UNIQUE ... WHERE returned_at IS NULL` |

### Constraints stop race conditions
Two librarians click "lend" at once: **check-then-insert** in Java lets both through, while a unique index in the DB does not, whatever writes the data.

```mermaid
flowchart TD
  A["Librarian 1: lend B0001"] --> C["INSERT loan"]
  B["Librarian 2: lend B0001"] --> C
  C --> D{"uq_loan_one_open_per_book"}
  D -->|"first"| E["Insert succeeds"]
  D -->|"second"| F["ERROR 1062 Duplicate entry"]
```

### Query traps
Most of the 30 queries just drill SELECT, JOIN and GROUP BY. What's worth remembering is a few traps around **NULL**, counting zeros, indexes and dates.

| Trap | Do this |
| --- | --- |
| Zero-count rows vanish | `LEFT JOIN` + `COUNT(right-table column)` |
| `JOIN` duplicates rows | Filter "at least one" with `EXISTS` |
| `DATEDIFF(column)` skips the index | Compare the bare column to a constant |
| `DATE(date_out) = CURRENT_DATE` | Half-open range, mind the timezone |

### Returning a book twice is harmless
Reading into Java and saving lets two clicks overwrite each other. One **compare-and-set** statement writes only if the loan is still open: 1 row first, 0 rows after.

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty = GREATEST(
      DATEDIFF(NOW(), due_date), 0) * 0.500
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

### Remember
- DB constraints still matter after Java validation.
- Overdue always includes `returned_at IS NULL`.
- Filter before grouping in `WHERE`, thresholds after in `HAVING`.
- Natural keys change: use `BIGINT` + `UNIQUE (card_no)`.
### Interview points
- Why is `UNIQUE(book_id)` wrong? → It blocks lending again after a return.
- Java validates, why DB constraints? → Check-then-insert loses to race conditions.
- Make returns idempotent? → `UPDATE ... WHERE returned_at IS NULL`, check the row count.
### Common mistakes
- `DELETE` a book with loan history: FK error, prefer soft delete.
- `ORDER BY price LIMIT 1` drops books tied on price.
- Wrapping a column in a function so the index can't be used.
::::

> The library lends books to members. A copy can only be borrowed by one person. Late returns are fined per day. Print the list of unreturned books.

Every practice brief looks something like this, with a table diagram attached. The easiest thing is to hand all of it to an AI, and a minute later you have the DDL and thirty queries. Before you do that, take a pen and go through the brief sentence by sentence.

## The last sentence has no answer

"The list of unreturned books." The loan table in the diagram has a loan date, a due date and a penalty, but no return date. No query, however clever, can help. Add `returned_at`, NULL while the book is out.

Read on and a few more turn up. The due date allows NULL, and a loan without a due date is never overdue, so both dates have to be `NOT NULL`. The penalty can go negative; add `CHECK (penalty >= 0)`. The diagram draws books and loans as 1-1, although one copy is borrowed many times over the years. And does "delete a book" mean really delete it, or hide it? Really deleting a book that someone has borrowed loses the history. That one has to go back to whoever wrote the brief.

## UNIQUE works for exactly one week

"A copy can only be borrowed by one person" sounds like `UNIQUE(book_id)` on the loan table. The test is green: a second person asking for the same copy is refused. In the second week the books come back, and none of them can be borrowed again.

The brief talks about one moment, while `UNIQUE` counts every row there has ever been. The test was missing a step: borrow, return, borrow again.

The fix removes `UNIQUE` and checks in Java instead: look for an open loan on this copy, and insert one if there is none. One afternoon two librarians click "lend" 40 ms apart. Both look, both find nothing, and copy B0001 ends up in two open loans.

```mermaid
flowchart LR
  R["Rule: one copy,<br/>one borrower"] --> W["UNIQUE(book_id)<br/>can never be borrowed again"]
  R --> J["check in Java<br/>race slips through in 40 ms"]
  R --> P["at most one open loan<br/>constraint in the DB"]
```

## Count only the loans that are open

What we need is a constraint inside the database that applies only to unreturned loans. PostgreSQL has it built in, a partial unique index, in one line. MySQL doesn't, so we take a detour:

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

While a loan is open, `open_book_id` equals the book's code; once it's returned, it becomes NULL. `UNIQUE` allows any number of NULLs, so the history can keep growing while there is only ever one open loan.

When two librarians click together now, the second gets error 1062. Spring turns it into a `DuplicateKeyException`; catch it and answer "this book is on loan" instead of letting it become a 500. The check in Java can stay, to tell the user early, but nothing depends on it alone any more.

A real table also needs foreign keys to the book, the member and the staff member who issued the loan. The code printed on a book's label will change one day, so in a real system I would use a separate id as the primary key and keep the code in a `UNIQUE` column.

## Now the queries

With the schema right, the queries are usually short. There are three places I always check again, whoever wrote them. Any question about overdue books needs `returned_at IS NULL`, or books returned last year still count. "Each member with their number of loans" has to show 0 for people who never borrowed, which means a `LEFT JOIN` and counting a column of the loan table. "Today's loans" compares `date_out` with the range from the start of today to the start of tomorrow, in the library's time zone. The reasons are in [the post on JOIN and GROUP BY](https://steelreed.com/en/posts/bai-tap-sql-join-group-by/).

Test data should have five people: returned on time, returned late, overdue now, borrowed today, and never borrowed.

## Exercises

### Exercise 1: Returned twice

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
