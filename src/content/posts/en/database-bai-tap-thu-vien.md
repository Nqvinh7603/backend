---
title: "Databases: the library exercise, fixing the brief and reviewing the schema before querying"
description: "The library exercise in real working order: fix the brief, turn business rules into constraints, emulate a partial unique index on MySQL, make returns idempotent, review schemas and SQL an AI wrote; 30 queries with solutions for extra practice."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [schema-design, partial-unique-index, check-constraint, sargable, semi-join]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · **4. Library exercise** · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · **4. Library exercise** · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

:::summary
```mermaid
flowchart LR
  R["Brief: one book<br/>one borrower"] --> W["UNIQUE(book_id)<br/>no second loan ever"]
  R --> J["check in Java<br/>a 40 ms race slips through"]
  R --> P["at most one open loan<br/>constraint in the DB"]
```

- Before querying, check the schema answers the business questions: the brief has no `returned_at`.
- "A book is lent to one member" means at most **one open loan**, not `UNIQUE(book_id)`.
- MySQL has no partial index: a generated column (NULL once returned) + `UNIQUE`.
- DB constraints stop the race a check-then-insert in Java lets through; a return is one compare-and-set.
- AI writes 30 queries in a minute; you fix the brief, review the schema, catch NULL traps, `COUNT(column)` for zeros, dates.

**Read on if:** you're about to turn a business brief into a schema, or review a schema and SQL an AI generated.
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

## 1. The real problem

The brief says "a book is lent to one member". The first schema used `UNIQUE(book_id)`: tests green, but in week two no book could be lent again. The fix moved the check into Java; two librarians clicked 40 ms apart and B0001 ended up in 2 open loans.

## 2. Why the schema is wrong before any query is written

**Key idea:** the brief speaks in time ("at any moment"), while a plain constraint applies to every row forever; and a rule only holds when it lives in the database.

```mermaid
flowchart LR
  B["Book B0001"] --> L1["loan 1: returned"]
  B --> L2["loan 2: returned"]
  B --> L3["loan 3: open"]
  L3 --> C{"at most one<br/>open loan"}
```

A book has many loans over time (1-n), but only one open at a time. A careful read of the brief gives five fixes:

| # | Problem | Fix |
| --- | --- | --- |
| 1 | Asks about "books not yet returned" and "slips that weren't late" with no return-date column | Add `returned_at DATETIME NULL` (NULL = not returned yet) |
| 2 | `UNIQUE(book_id)`: each book can only ever be borrowed once | At any time, at most one *open* loan per book |
| 3 | The "Book 1-1 Loan" relationship | **Book 1-n Loan** (over time), at most one open loan |
| 4 | Date out and due date nullable; no `CHECK (penalty >= 0)` | `NOT NULL` + CHECK |
| 5 | Book genre | `CHECK ... IN (...)` (MySQL ≥ 8.0.16), or a `book_type` table + FK |

This isn't a Java problem: a Go or Node.js service that checks "is the book on the shelf" and then inserts has the same race; only a database constraint stands in front of every write path.

## 3. Mental model

**Key idea:** translate each sentence of the brief into a question the schema must answer and a constraint the database enforces; any sentence you can't translate is a question to ask.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| `NOT NULL`, `CHECK` | required values, a fixed domain (`gender IN ('M', 'F')`) | a list that changes: lookup table + FK |
| Plain `UNIQUE` | unique forever (card number) | unique "at any moment" |
| Partial unique | at most one open loan per book | a rule that spans several tables |
| Foreign key, default `RESTRICT` | rows with history (books, members) | |
| Soft delete | the loan history must be kept | the law requires a real delete |
| Check in the application | an early, friendly error | it's the only line of defence |

When the brief is ambiguous ("delete", "not late"), write down the reading you chose, or ask.

## 4. In SQL and Java

**Key idea:** the "one open loan" rule is two lines of DDL; Java only has to turn the violation into a business message.

```sql
-- MySQL: the generated column only has a value while the loan is open
CREATE TABLE loan (
  invoice_no   INT AUTO_INCREMENT PRIMARY KEY,
  book_id      VARCHAR(5) NOT NULL,
  date_out     DATETIME   NOT NULL,
  due_date     DATETIME   NOT NULL,
  returned_at  DATETIME   NULL,
  open_book_id VARCHAR(5) AS (CASE WHEN returned_at IS NULL THEN book_id END) STORED,
  CONSTRAINT uq_loan_one_open_per_book UNIQUE (open_book_id),
  CONSTRAINT chk_loan_dates CHECK (date_out < due_date)
);

-- PostgreSQL: partial unique index
CREATE UNIQUE INDEX uq_loan_open ON loan (book_id) WHERE returned_at IS NULL;

-- Returning a book: compare-and-set, a second click updates 0 rows
UPDATE loan SET returned_at = NOW()
WHERE invoice_no = 1003 AND returned_at IS NULL;
```

In Spring, error 1062 reaches you as a `DuplicateKeyException` (a subclass of `DataIntegrityViolationException`); catch it to answer "the book is already on loan" instead of a 500. For the return, check the row count `executeUpdate()` returns.

Other languages: Go, Node.js and C# use the same DDL and catch the unique violation the same way. Every statement was run on MySQL 8.4; the full brief, DDL, sample data and the pre-production extras are in the folds. Background: [tables and basic SQL](/en/posts/database), [ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by), [normalization](/en/posts/database-phan-2).

::::deep[The original brief: entities and rules]
**Key idea:** a library tracks members, staff, publishers, books and loan slips; each borrowing is one slip, issued by one staff member.

| Relationship | Rule |
| --- | --- |
| Member – book | A member can borrow many books; at any given time, a book is in the hands of only one member |
| Staff – slip | Each slip is issued by exactly one staff member; a staff member issues many slips |
| Publisher – book | A publisher publishes many books; each book has exactly one publisher |
::::

::::deep[Detailed attributes and constraints from the brief]
- Member: card number (string ≤ 5 chars, key), surname, given name (≤ 15), address (≤ 50), date of birth, gender (`M`/`F` only), phone (≤ 15); all required.
- Staff: auto-increment id, surname, given name, date of birth (required), hire date.
- Book: id (≤ 5 chars), genre (one of: novel, historical, for kids, poems, crime story, science fiction, science), price (decimal, 3 decimal places), title (required).
- Publisher: auto-increment id, name, city (≤ 50), phone (≤ 15); all required.
- Loan slip: auto-increment number, date out, due date (date out must be before due date), penalty (decimal, 3 decimal places, non-negative, default 0).
::::

::::deep[Partial index, generated column and lookup table]
:::til[MySQL has no partial index: emulate it with a generated column + UNIQUE]{level=mid}
`open_book_id` equals `book_id` while the loan is open and `NULL` once returned. MySQL allows many NULLs in a unique index, so only open loans are checked. PostgreSQL: `CREATE UNIQUE INDEX ... ON loan(book_id) WHERE returned_at IS NULL`.
:::

- A **partial index** only contains rows that match a condition. MySQL doesn't have one; PostgreSQL does.
- A **generated column** is a column the database computes from others; here `open_book_id` stands in for the partial index's `WHERE`.
- If genres change often, a `book_type` lookup table with an FK beats `CHECK ... IN (...)`, because adding a genre then doesn't need an `ALTER TABLE`.
::::

::::deep[ERD]
**Key idea:** four 1-n relationships: members, staff and books point to loan slips; publishers point to books.

```mermaid
erDiagram
  MEMBER    ||--o{ LOAN : borrows
  EMPLOYEE  ||--o{ LOAN : issues
  BOOK      ||--o{ LOAN : "is lent in"
  PUBLISHER ||--o{ BOOK : publishes
  MEMBER {
    string card_no PK
    string surname
    string given_name
    string address
    date birth_date
    char gender
    string phone
  }
  EMPLOYEE {
    int emp_id PK
    string surname
    string given_name
    date birth_date
    datetime hired_at
  }
  PUBLISHER {
    int pub_id PK
    string name
    string city
    string phone
  }
  BOOK {
    string book_id PK
    string type
    decimal price
    string title
    int pub_id FK
  }
  LOAN {
    int invoice_no PK
    string card_no FK
    int emp_id FK
    string book_id FK
    datetime date_out
    datetime due_date
    datetime returned_at
    decimal penalty
  }
```
::::

::::deep[Creating the tables]
**Key idea:** put every rule of the brief into constraints (`NOT NULL`, `CHECK`, FK, `UNIQUE`) so the database keeps the data correct no matter who writes it.

```sql
CREATE TABLE member (
  card_no    VARCHAR(5)  PRIMARY KEY,
  surname    VARCHAR(15) NOT NULL,
  given_name VARCHAR(15) NOT NULL,
  address    VARCHAR(50) NOT NULL,
  birth_date DATE        NOT NULL,
  gender     CHAR(1)     NOT NULL CHECK (gender IN ('M', 'F')),
  phone      VARCHAR(15) NOT NULL
);

CREATE TABLE employee (
  emp_id     INT AUTO_INCREMENT PRIMARY KEY,
  surname    VARCHAR(15) NOT NULL,
  given_name VARCHAR(15) NOT NULL,
  birth_date DATE        NOT NULL,
  hired_at   DATETIME
);

CREATE TABLE publisher (
  pub_id INT AUTO_INCREMENT PRIMARY KEY,
  name   VARCHAR(50) NOT NULL,
  city   VARCHAR(50) NOT NULL,
  phone  VARCHAR(15) NOT NULL
);

CREATE TABLE book (
  book_id VARCHAR(5)    PRIMARY KEY,
  type    VARCHAR(20)   NOT NULL CHECK (type IN ('novel', 'historical', 'for kids', 'poems',
                                                 'crime story', 'science fiction', 'science')),
  price   DECIMAL(10,3) NOT NULL CHECK (price >= 0),
  title   VARCHAR(255)  NOT NULL,
  pub_id  INT           NOT NULL,
  CONSTRAINT fk_book_publisher FOREIGN KEY (pub_id) REFERENCES publisher(pub_id)
);

CREATE TABLE loan (
  invoice_no   INT AUTO_INCREMENT PRIMARY KEY,
  card_no      VARCHAR(5)    NOT NULL,
  emp_id       INT           NOT NULL,
  book_id      VARCHAR(5)    NOT NULL,
  date_out     DATETIME      NOT NULL,
  due_date     DATETIME      NOT NULL,
  returned_at  DATETIME      NULL,
  penalty      DECIMAL(10,3) NOT NULL DEFAULT 0 CHECK (penalty >= 0),
  -- only set while the loan is open -> the unique key only applies to open loans
  open_book_id VARCHAR(5) AS (CASE WHEN returned_at IS NULL THEN book_id END) STORED,
  CONSTRAINT chk_loan_dates CHECK (date_out < due_date),
  CONSTRAINT uq_loan_one_open_per_book UNIQUE (open_book_id),
  CONSTRAINT fk_loan_member   FOREIGN KEY (card_no) REFERENCES member(card_no),
  CONSTRAINT fk_loan_employee FOREIGN KEY (emp_id)  REFERENCES employee(emp_id),
  CONSTRAINT fk_loan_book     FOREIGN KEY (book_id) REFERENCES book(book_id),
  KEY idx_loan_card (card_no),
  KEY idx_loan_book (book_id),
  KEY idx_loan_emp_date (emp_id, date_out)
);
```

:::pitfall[An application-level check-then-insert can't stop two concurrent loans]{level=mid}
Two librarians click "lend" at once: an application-level check-then-insert (check first, then write) lets both through, while `uq_loan_one_open_per_book` stops it in the database:

```text
ERROR 1062 (23000): Duplicate entry 'B0001' for key 'loan.uq_loan_one_open_per_book'
```

Race conditions: see [transactions and locking](/en/posts/transaction-isolation-locking).
:::
::::

::::deep[Sample data]
**Key idea:** loan dates are relative to `NOW()`, so "overdue" and "today" stay meaningful whenever you run it.

Every case is covered: returned on time, returned late, overdue, not yet due, borrowed today. M0004 has never borrowed anything; "Little Lantern" at 8.5 is currently on loan.

```sql
INSERT INTO member VALUES
 ('M0001', 'Vu',   'Minh Anh',  '12 Hang Bai, Hanoi',  '1996-02-14', 'F', '0901000001'),
 ('M0002', 'Dang', 'Quoc Bao',  '45 Le Loi, Hue',      '1991-08-30', 'M', '0901000002'),
 ('M0003', 'Ngo',  'Thanh Tam', '7 Tran Phu, Da Nang', '2000-12-01', 'M', '0901000003'),
 ('M0004', 'Ly',   'Thu Ha',    '88 Nguyen Hue, HCMC', '1989-05-19', 'F', '0901000004');

INSERT INTO employee (surname, given_name, birth_date, hired_at) VALUES
 ('Bui', 'Duc Long', '1990-03-03', '2023-01-09 08:00:00'),
 ('Mai', 'Ngoc Lan', '1995-10-21', '2024-06-01 08:00:00'),
 ('Cao', 'Van Khoa', '1987-07-07', '2022-02-14 08:00:00');

INSERT INTO publisher (name, city, phone) VALUES
 ('Red River Books',   'Hanoi',            '0241000001'),
 ('Southern Press',    'Ho Chi Minh City', '0281000002'),
 ('Central Coast Pub', 'Da Nang',          '0236100003'),
 ('Tiny Shelf',        'Hanoi',            '0241000004');

INSERT INTO book VALUES
 ('B0001', 'novel',           21.500, 'The Quiet Harbor',       1),
 ('B0002', 'historical',      18.000, 'Dynasties of the Delta', 2),
 ('B0003', 'crime story',     24.900, 'The Last Alibi',         1),
 ('B0004', 'crime story',     19.750, 'Cold Ledger',            3),
 ('B0005', 'science fiction', 27.000, 'Orbit of Glass',         2),
 ('B0006', 'for kids',         8.500, 'Little Lantern',         4),
 ('B0007', 'science',         32.000, 'How Engines Think',      1),
 ('B0008', 'poems',           12.250, 'Monsoon Lines',          3),
 ('B0009', 'novel',           16.000, 'Paper Kites',            1);

INSERT INTO loan (card_no, emp_id, book_id, date_out, due_date, returned_at) VALUES
 ('M0001', 1, 'B0003', NOW() - INTERVAL 60 DAY, NOW() - INTERVAL 46 DAY, NOW() - INTERVAL 50 DAY), -- returned on time
 ('M0001', 2, 'B0004', NOW() - INTERVAL 40 DAY, NOW() - INTERVAL 26 DAY, NOW() - INTERVAL 20 DAY), -- returned late
 ('M0001', 1, 'B0001', NOW() - INTERVAL 20 DAY, NOW() - INTERVAL 6 DAY,  NULL),                    -- 6 days overdue
 ('M0002', 3, 'B0005', NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 16 DAY, NULL),                    -- 16 days overdue
 ('M0002', 1, 'B0002', NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 4 DAY,  NULL),                    -- out, not yet due
 ('M0003', 2, 'B0003', NOW() - INTERVAL 1 HOUR, NOW() + INTERVAL 14 DAY, NULL),                    -- borrowed today
 ('M0003', 2, 'B0006', NOW() - INTERVAL 2 HOUR, NOW() + INTERVAL 14 DAY, NULL);                    -- borrowed today
```
::::

::::deep[Returning a book and charging the penalty in one statement]
**Key idea:** a real system has to survive concurrent users and years of data.

**7.1. Returning a book and charging the penalty in one statement**

Loading the loan into Java, setting `returnedAt` and `penalty`, then saving means two "return" clicks run two read-modify-write cycles. Fold it into one conditional `UPDATE`:

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty     = GREATEST(DATEDIFF(NOW(), due_date), 0) * 0.500   -- 0.5 per day late
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

:::pitfall[Returning a book twice: without `returned_at IS NULL` the return date and penalty get overwritten]{level=mid}
Without `AND returned_at IS NULL`, the second click overwrites the real return date and adds to the penalty. With it, the statement is a **compare-and-set**: 1 row the first time, 0 after.
:::
::::

::::deep[Compare-and-set and idempotency]
- Read-modify-write: read, change in the app, write back; two librarians clicking at once (or one person double-clicking) overwrite each other.
- **Compare-and-set**: write only if the data is still what you expect (here: the loan is still open).
- The application checks that `executeUpdate()` returned 0 and reports "this loan has already been returned" instead of a generic error.
- That makes "return a book" idempotent: calling it many times has the same effect as once.
::::

::::deep[Indexes for the hot queries]
Hot queries: "overdue loans" (#7, #27), "books member X currently has", "today's slips" (#28, already served by `idx_loan_emp_date (emp_id, date_out)`). For overdue loans:

```sql
CREATE INDEX idx_loan_open_due ON loan (returned_at, due_date);
```

Check it with `EXPLAIN`: [indexes and query performance](/en/posts/database-phan-3).
::::

::::deep[Indexing open loans on MySQL and PostgreSQL]
| DB | Approach |
| --- | --- |
| MySQL | `returned_at IS NULL` is an equality on the first column, so `due_date < ?` can still range-scan the second |
| PostgreSQL | A partial index `ON loan (due_date) WHERE returned_at IS NULL` holds only open loans and is far smaller |
::::

::::deep[Natural key or surrogate key]
The `VARCHAR(5)` card number is a **natural key** and will change one day. Safer: `id BIGINT AUTO_INCREMENT PRIMARY KEY` (a **surrogate key**) + `UNIQUE (card_no)`.
::::

::::deep[Why natural keys are risky]
:::tradeoff[`card_no` as the primary key, or a `BIGINT` surrogate key]{level=senior}
The brief makes the `VARCHAR(5)` card number the primary key of `member`: a **natural key** (taken from business data). Pros: no extra column, and the data is easy to read.

Cons:

- A card number will change one day (lost card, reissue, a switch to 8 characters). Changing a PK means updating every FK in `loan` and every external system that stored it.
- In InnoDB every secondary index carries the PK, so a long PK makes every index bigger.

The safer choice: `id BIGINT AUTO_INCREMENT PRIMARY KEY` (a **surrogate key** that never changes) plus `UNIQUE (card_no)` to keep the business rule. Keep a natural key only when it's truly immutable (ISO country codes, currency codes).
:::
::::

::::deep[Data that grows over time]
The `loan` table only ever grows; closed loans end up as almost all of it but are rarely read.

| Approach | Cost |
| --- | --- |
| A batch job moves loans closed more than N years ago into `loan_archive` | One more job to run |
| Partition by `date_out`, drop an old partition in one statement | MySQL doesn't support foreign keys on partitioned tables; decide at design time |
::::

## 5. Working with AI

**Key idea:** AI writes DDL and queries faster than you, but doesn't know what the brief is missing and invents sample data that's too "clean", so bugs sleep until production.

**Hand to the AI:** DDL from an ERD you've settled, first drafts of the queries (like the 30 in section 6), sample data relative to `NOW()` covering: returned on time, returned late, overdue, borrowed today, never borrowed.

**Check yourself in AI-written code:**

- [ ] Every business question in the brief has a column that answers it (e.g. `returned_at`).
- [ ] An "at any moment" rule is a partial unique, not a plain `UNIQUE`.
- [ ] Date out and due date are `NOT NULL`; there's `CHECK (penalty >= 0)` and `CHECK (date_out < due_date)`.
- [ ] Every overdue condition includes `returned_at IS NULL`.
- [ ] "Each X with its count" uses `LEFT JOIN` + `COUNT(right-table column)`.
- [ ] Date conditions compare bare columns, use half-open ranges, and take day boundaries in the business time zone.
- [ ] The return statement has `AND returned_at IS NULL` and checks the row count.

**Sample prompt:**

```text
Here is the business brief for a library system and the DDL you just wrote.
1. List every business question in the brief and the column that answers it; say which ones have no column.
2. For each rule ("a book is lent to one member"...), which constraint in the DDL enforces it? Which rules are only checked in the application?
3. List the ambiguous parts of the brief and ask me; don't pick for me.
4. Generate sample data relative to NOW() covering: returned on time, returned late, overdue, borrowed today, a member who never borrowed.
Don't write queries until I've answered step 3.
```

## 6. Exercises for the AI era

**Key idea:** train judgment on schemas and SQL someone else wrote: find a mistranslated rule, pick the right query, read a book-return incident.

### Exercise 1: Review the `loan` table an AI wrote

The AI returns the DDL below, saying "two members can't borrow the same book, the DB enforces it". Find the bugs, give a test that proves them, and fix them.

```sql
CREATE TABLE loan (
  invoice_no  INT AUTO_INCREMENT PRIMARY KEY,
  card_no     VARCHAR(5) NOT NULL,
  book_id     VARCHAR(5) NOT NULL UNIQUE,
  date_out    DATETIME,
  due_date    DATETIME,
  returned_at DATETIME NULL,
  penalty     DECIMAL(10,3) DEFAULT 0
);
```

::::deep[Exercise 1 solution]
- **`book_id ... UNIQUE`** does stop two members holding the same book, but also blocks every new loan after a return. Test: lend B0001, return it, lend it again; the second loan fails with error 1062. Fix: drop the `UNIQUE`, add `open_book_id` + `uq_loan_one_open_per_book` (MySQL) or a partial unique index (PostgreSQL).
- `date_out` and `due_date` allow NULL: a loan with no due date is never overdue. Add `NOT NULL` and `CHECK (date_out < due_date)`.
- `penalty` lacks `NOT NULL` and `CHECK (penalty >= 0)`.
- No foreign keys to `member`, `book`, `employee`, and no `emp_id` column (each loan is issued by one employee).
::::

### Exercise 2: Pick one of three queries the AI proposed

Requirement: "books not yet returned and more than 7 days overdue" (query 27), with an index on `loan (returned_at, due_date)`. Pick one and reject the other two with reasons.

```sql
-- A
SELECT book_id FROM loan WHERE DATEDIFF(NOW(), due_date) > 7;
-- B
SELECT book_id FROM loan WHERE returned_at IS NULL AND DATEDIFF(NOW(), due_date) > 7;
-- C
SELECT book_id FROM loan WHERE returned_at IS NULL AND due_date < NOW() - INTERVAL 7 DAY;
```

::::deep[Exercise 2 solution]
- **Pick C.** It means the right thing (open loans only) and it's **sargable**: the bare `due_date` column is compared with a constant, so the `(returned_at, due_date)` index applies (equality on the first column, range on the second).
- **A** means the wrong thing: books returned long ago still count as overdue, because `returned_at IS NULL` is missing.
- **B** means the right thing but wraps the column in `DATEDIFF`, so the `due_date` part of the index can't be used.
- On PostgreSQL you could replace the index with a partial index `ON loan (due_date) WHERE returned_at IS NULL`.
::::

### Exercise 3: Read a book-return incident

M0002 complains: loan 1003 was returned on time last week, but now shows a 3.0 penalty and today as the return date. The log has two "return book" commands for loan 1003; the second came from a job replaying the queue 6 days later. The code loads the loan into Java, sets `returnedAt` and `penalty`, then saves. Diagnose, say what you do in 15 minutes, and fix the root cause.

::::deep[Exercise 3 solution]
- **Diagnosis:** the return isn't idempotent. The read-modify-write in Java doesn't check that the loan is already closed, so the replay overwrites the real return date and charges 6 days × 0.5 = 3.0.
- **15 minutes:** fix loan 1003 by hand back to the right return date and penalty (from the first log entry), pause the replay job, and search the log for other loans overwritten the same way.
- **Root fix:** one `UPDATE ... WHERE invoice_no = ? AND returned_at IS NULL` (compare-and-set); the replay updates 0 rows and the application says "already returned". You can also record processed event ids to stop replays at the queue level.
::::

::::deep[Extra practice: 30 queries and the trap table]
**Key idea:** write each query yourself first, then open the solutions to compare; what's worth remembering is a few traps around NULLs, zero counts, indexes and dates.

1. All book details.
2. Name and address of all male members.
3. Total price of all books.
4. Staff names and birth dates, oldest first.
5. Title and price of `novel` books, most expensive first.
6. Number of publishers.
7. Title and due date of loans that are currently overdue.
8. Number of books per genre.
9. All details of books borrowed by member M0001.
10. Set the price of every `historical` book to 25.99.
11. Delete books priced under 10.
12. Title and date out of `science fiction` books that were borrowed.
13. Average book price.
14. Title and publisher of books whose title starts with "The".
15. Title and date out of books borrowed by M0002 that cost more than 20.
16. Books and their publisher, only books with at least one loan.
17. Number of books per publisher.
18. Title and publisher of books priced above the average.
19. Every member and how many loans they've had.
20. Title and publisher of the most and least expensive books.
21. Total number of books published by the publishers.
22. Books and their publisher that have at least one loan returned on time.
23. Members who have borrowed books, with their loan count, highest first.
24. Books per publisher, only publishers with at least two books.
25. Members who borrowed `crime story` books at least twice.
26. Books currently out, their date out, and how many days overdue.
27. Title and publisher of books still out and more than 7 days overdue.
28. How many slips each staff member issued today.
29. Books with at least one loan whose publisher is in Hanoi, with their loan count.
30. Books cheaper than the overall average price and published in Hanoi.

| Query | Trap | Do this |
| --- | --- | --- |
| #7, #26, #27 | Books returned long ago still count as overdue | Always include `returned_at IS NULL` |
| #17, #19, #28 | Rows without loans vanish | `LEFT JOIN` + `COUNT(right-table column)` to show 0 |
| #11 | `DELETE FROM book WHERE price < 10` fails on the FK | Ask what "delete" means; a library should soft delete |
| #27 | `DATEDIFF(...) > 7` isn't **sargable** | `due_date < <constant>` |
| #28 | `DATE(date_out) = CURRENT_DATE` | Condition in `ON`, half-open range `[today, tomorrow)`, mind the time zone |
| #21, #22, #30 | Ambiguous brief | Pick a reading and say so, or ask |
::::

::::deep[Deleting rows with history, sargability and "today"]
:::tradeoff[Deleting rows that have history: skip, delete the history, or soft delete]{level=mid}
A plain `DELETE FROM book WHERE price < 10` **fails on the FK** if the book has ever been lent ("Little Lantern" at 8.5 is currently on loan). Three options:

- Skip books with history (the solution to #11).
- Delete the loan history first: loses audit data, not recommended.
- Soft delete (`is_active = 0`): mark the row as deleted instead of removing it. For a library I'd do this.

The question to ask whoever wrote the requirement is what "delete" actually means.
:::

:::pitfall[Wrapping a column in a function makes the predicate non-sargable]{level=mid}
Write `due_date < <constant>` rather than `DATEDIFF(...) > 7` (#27). Wrapping the column in a function means the predicate is no longer **sargable** (able to use an index), so the index on `due_date` is ignored. Comparing the bare column to a precomputed constant can use it.
:::

:::pitfall[Counting "today": condition in `ON`, a half-open range, and the time zone]{level=mid}
#28 counts the slips each staff member issued "today" with `employee LEFT JOIN loan`. Three things are easy to get wrong:

- The date condition goes in `ON`, not `WHERE`, so staff who issued nothing still show up with 0.
- A half-open range `[today, tomorrow)` instead of `DATE(date_out) = CURRENT_DATE` lets the `(emp_id, date_out)` index be used.
- `CURRENT_DATE` uses the MySQL session time zone. If the server runs in UTC and the library is in Vietnam (UTC+7), anything between midnight and 7 a.m. lands on the previous day. Compute the day boundaries in the application using the business time zone and pass them in as parameters.
:::
::::

::::deep[Solutions to queries 1–10]
**1. All book details.**

```sql
SELECT * FROM book;
```

In real code, list the columns instead of `*`: you avoid pulling unused columns over the network, and adding a column to the table won't break your mapping.

**2. Name and address of all male members.**

```sql
SELECT CONCAT(surname, ' ', given_name) AS full_name, address
FROM member
WHERE gender = 'M';
```

**3. Total price of all books.**

```sql
SELECT SUM(price) AS total_price FROM book;
```

**4. Staff names and birth dates, oldest first.**

```sql
SELECT surname, given_name, birth_date
FROM employee
ORDER BY birth_date ASC;
```

**5. Title and price of `novel` books, most expensive first.**

```sql
SELECT title, price
FROM book
WHERE type = 'novel'
ORDER BY price DESC;
```

**6. Number of publishers.**

```sql
SELECT COUNT(*) AS publisher_count FROM publisher;
```

**7. Title and due date of loans that are currently overdue.**

```sql
SELECT b.title, l.due_date
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.returned_at IS NULL
  AND l.due_date < NOW();
```

Without `returned_at IS NULL`, books returned long ago still count as overdue.

**8. Number of books per genre.**

```sql
SELECT type, COUNT(*) AS book_count
FROM book
GROUP BY type
ORDER BY book_count DESC;
```

**9. All details of books borrowed by member M0001.**

```sql
SELECT DISTINCT b.*
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.card_no = 'M0001';
```

`DISTINCT` because a member may borrow the same book more than once. `WHERE b.book_id IN (SELECT book_id FROM loan WHERE card_no = 'M0001')` is also correct and de-duplicates naturally.

**10. Set the price of every `historical` book to 25.99.**

```sql
UPDATE book SET price = 25.990 WHERE type = 'historical';
```
::::

::::deep[Solutions to queries 11–20]
**11. Delete books priced under 10.**

```sql
DELETE FROM book
WHERE price < 10
  AND NOT EXISTS (SELECT 1 FROM loan l WHERE l.book_id = book.book_id);
```

Why the `NOT EXISTS` is needed: see the "Deleting rows that have history" block above.

**12. Title and date out of `science fiction` books that were borrowed.**

```sql
SELECT b.title, l.date_out
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE b.type = 'science fiction';
```

**13. Average book price.**

```sql
SELECT ROUND(AVG(price), 3) AS avg_price FROM book;
```

**14. Title and publisher of books whose title starts with "The".**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.title LIKE 'The%';
```

:::pitfall[`LIKE` is case-insensitive on MySQL 8 but case-sensitive on PostgreSQL]{level=junior}
MySQL 8's default collation (`utf8mb4_0900_ai_ci`) is case-insensitive, so `'the%'` matches too. PostgreSQL is case-sensitive; use `ILIKE` or `lower()`.
:::

**15. Title and date out of books borrowed by M0002 that cost more than 20.**

```sql
SELECT b.title, l.date_out
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.card_no = 'M0002'
  AND b.price > 20;
```

**16. Books and their publisher, only books with at least one loan.**

```sql
SELECT b.book_id, b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM loan l WHERE l.book_id = b.book_id);
```

:::tradeoff[`EXISTS` vs `JOIN` for "has at least one"]{level=mid}
`EXISTS` is a **semi-join**: it stops at the first matching loan and never duplicates rows. With `JOIN loan`, a book borrowed twice appears twice and you'd need `DISTINCT`.
:::

**17. Number of books per publisher.**

```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS book_count
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

`LEFT JOIN` so publishers with no books still show up with 0.

**18. Title and publisher of books priced above the average.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

A non-correlated subquery (one that doesn't depend on the outer row) runs only once.

**19. Every member and how many loans they've had.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(l.invoice_no) AS loan_count
FROM member m
LEFT JOIN loan l ON l.card_no = m.card_no
GROUP BY m.card_no, m.surname, m.given_name;
```

M0004 has never borrowed anything and shows up with 0.

**20. Title and publisher of the most and least expensive books.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price = (SELECT MAX(price) FROM book)
   OR b.price = (SELECT MIN(price) FROM book);
```

:::pitfall[`ORDER BY ... LIMIT 1` misses ties]{level=junior}
Filtering `WHERE price = (SELECT MAX(price) FROM book) OR price = (SELECT MIN(price) FROM book)` returns **every** book tied for first or last. `ORDER BY price DESC LIMIT 1` would return just one and could miss ties.
:::
::::

::::deep[Solutions to queries 21–30]
**21. Total number of books published by the publishers.**

The wording is ambiguous. If it's a single number, `SELECT COUNT(*) FROM book;`. I read it as "books per publisher plus a grand total":

```sql
SELECT COALESCE(p.name, 'TOTAL') AS publisher, COUNT(*) AS book_count
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
GROUP BY p.name WITH ROLLUP;
```

:::til[`WITH ROLLUP` adds a total row; `GROUPING()` tells it apart from real NULLs]{level=mid}
`WITH ROLLUP` adds a grand-total row (with the group column set to NULL). PostgreSQL writes it as `GROUP BY ROLLUP (p.name)`. `COALESCE` gets confused if the group column has real NULLs; use `GROUPING(p.name)` to tell them apart.
:::

**22. Books and their publisher that have at least one loan returned on time.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (
  SELECT 1 FROM loan l
  WHERE l.book_id = b.book_id
    AND l.returned_at IS NOT NULL
    AND l.returned_at <= l.due_date
);
```

"Not late" needs a precise definition: I take it as *returned* and *returned by the due date*. An open loan that isn't due yet can't be judged.

**23. Members who have borrowed books, with their loan count, highest first.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(*) AS loan_count
FROM member m
JOIN loan l ON l.card_no = m.card_no
GROUP BY m.card_no, m.surname, m.given_name
ORDER BY loan_count DESC;
```

Unlike #19, this uses an `INNER JOIN` because we only want members who *have* borrowed.

**24. Books per publisher, only publishers with at least two books.**

```sql
SELECT p.pub_id, p.name, COUNT(*) AS book_count
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**25. Members who borrowed `crime story` books at least twice.**

```sql
SELECT m.card_no, m.surname, m.given_name, COUNT(*) AS crime_loans
FROM member m
JOIN loan l ON l.card_no = m.card_no
JOIN book b ON b.book_id = l.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.surname, m.given_name
HAVING COUNT(*) >= 2;
```

The genre filter goes in `WHERE` (before grouping); the count threshold goes in `HAVING` (after). If it should be "two *different* books", use `COUNT(DISTINCT l.book_id)`.

**26. Books currently out, their date out, and how many days overdue.**

```sql
SELECT b.title, l.date_out,
       GREATEST(DATEDIFF(CURRENT_DATE, l.due_date), 0) AS days_overdue
FROM loan l
JOIN book b ON b.book_id = l.book_id
WHERE l.returned_at IS NULL;
```

MySQL's `DATEDIFF(a, b)` returns `a - b` in days. `GREATEST(..., 0)` shows 0 instead of a negative number for books that aren't due yet. PostgreSQL: `GREATEST(CURRENT_DATE - l.due_date::date, 0)`.

**27. Title and publisher of books still out and more than 7 days overdue.**

```sql
SELECT b.title, p.name AS publisher,
       DATEDIFF(CURRENT_DATE, l.due_date) AS days_overdue
FROM loan l
JOIN book b      ON b.book_id = l.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE l.returned_at IS NULL
  AND l.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

The condition compares the bare `due_date` to a constant so an index can be used (see the "Wrapping a column in a function" block above).

**28. How many slips each staff member issued today.**

```sql
SELECT e.emp_id, e.surname, e.given_name, COUNT(l.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN loan l
       ON l.emp_id = e.emp_id
      AND l.date_out >= CURRENT_DATE
      AND l.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.surname, e.given_name;
```

**29. Books with at least one loan whose publisher is in Hanoi, with their loan count.**

```sql
SELECT b.title, COUNT(*) AS loan_count
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
JOIN loan l      ON l.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**30. Books cheaper than the overall average price and published in Hanoi.**

```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

"The average price of all books" is the average of the whole table, so the subquery doesn't filter by city. If the brief meant the Hanoi-only average, the subquery would need the same join and city filter. Another point to clarify with the requirement's author.
::::

## Remember

- [ ] Why `UNIQUE(book_id)` is wrong; emulating a partial unique index on MySQL.
- [ ] DB constraints still matter after Java validation (races, many write paths).
- [ ] "Each X with its count" still shows zeros; `WHERE` vs `HAVING`.
- [ ] Sargable date conditions, half-open ranges, mind the time zone.
- [ ] An idempotent "return a book" with `UPDATE ... WHERE returned_at IS NULL`.
- [ ] Ambiguous brief ("delete", "not late"): ask.
- [ ] Let the AI write the queries; fix the brief and review the schema yourself with the section 5 checklist.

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
