---
title: "Databases: designing and querying a library system (exercise)"
description: "A complete exercise: analyse and fix the brief, draw the ERD, create tables with the right constraints, emulate a partial unique index on MySQL, then write 30 queries from basics to GROUP BY, EXISTS and ROLLUP."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [schema-design, partial-unique-index, check-constraint, sargable, semi-join]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · **4. Library exercise** · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

This post is one big exercise that practises the first three posts of the series: [tables and basic SQL](/en/posts/database), [ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) and [normalization](/en/posts/database-phan-2). It follows the order of real work: read the brief, find what's missing or wrong in it, draw the ERD, create tables with constraints so the database itself keeps the data correct, load sample data, then write 30 queries. It ends with what a senior engineer would add before taking this schema to production.

Dialect: MySQL 8. Every query in this post was run on MySQL 8.4.

## 1. The brief

**The brief (restated):** a library tracks **members**, **staff**, **publishers**, **books** and **loan slips**. Rules:

- A member can borrow many books. At any given time, a book is in the hands of only one member.
- Each borrowing creates a loan slip. Each slip is issued by exactly one staff member; a staff member issues many slips.
- A publisher publishes many books; each book has exactly one publisher.

Main attributes and constraints:

- Member: card number (string ≤ 5 chars, key), surname, given name (≤ 15), address (≤ 50), date of birth, gender (`M`/`F` only), phone (≤ 15); all required.
- Staff: auto-increment id, surname, given name, date of birth (required), hire date.
- Book: id (≤ 5 chars), genre (one of: novel, historical, for kids, poems, crime story, science fiction, science), price (decimal, 3 decimal places), title (required).
- Publisher: auto-increment id, name, city (≤ 50), phone (≤ 15); all required.
- Loan slip: auto-increment number, date out, due date (date out must be before due date), penalty (decimal, 3 decimal places, non-negative, default 0).

## 2. Analyse and fix the brief before writing code

This is a step a senior engineer should take with every requirement: **check that the model can actually answer the business questions**.

1. **No actual return date.** The brief asks about "books borrowed but not yet returned" and "slips that weren't late", but nothing records whether a book came back. I add `returned_at DATETIME NULL` (NULL = not returned yet).

:::til[MySQL has no partial index: emulate it with a generated column + UNIQUE]{level=mid}
**"A book can only be borrowed by one member".** The reference solution implements this as `UNIQUE(book_id)` on the loan table, which means each book can **only ever be borrowed once in its lifetime**. That makes no sense. The real rule is "at any time there's at most one *open* loan per book". MySQL has no partial indexes, so I use a generated column plus a unique key: `open_book_id` equals `book_id` while the loan is open and `NULL` once returned. MySQL allows many NULLs in a unique index, so only open loans are checked. PostgreSQL makes this a one-liner: `CREATE UNIQUE INDEX ... ON loan(book_id) WHERE returned_at IS NULL`.
:::

3. The "Book 1-1 Loan" relationship in the reference solution therefore becomes **Book 1-n Loan** (over time), with at most one open loan.
4. Date out and due date should be `NOT NULL`. The reference solution leaves them nullable and is missing the `CHECK (penalty >= 0)` the brief asks for.
5. Book genre: `CHECK ... IN (...)` works (MySQL ≥ 8.0.16). If genres change often, a `book_type` lookup table with an FK is better, because adding a genre then doesn't need an `ALTER TABLE`.

## 3. ERD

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

## 4. Creating the tables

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
The `loan` table has a unique index `uq_loan_one_open_per_book` so each book has at most one open loan. Trying to lend a book that's already out is rejected right at the database level:

```text
ERROR 1062 (23000): Duplicate entry 'B0001' for key 'loan.uq_loan_one_open_per_book'
```

This constraint matters more than any `if` in your Java code. If two librarians click "lend" at the same moment, an application-level check-then-insert will let both through; a unique index won't (see race conditions in [transactions and locking](/en/posts/transaction-isolation-locking)).
:::

## 5. Sample data

Loan dates are relative to `NOW()` so that "overdue" and "today" stay meaningful whenever you run it.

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

## 6. The 30 queries

The original brief has 30 requirements, but the answer key only covers the first 15, and its answer to #15 filters on the wrong member (the question asks for M0002, the answer uses M0001). Here are my solutions to all 30.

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

Without `returned_at IS NULL`, books returned long ago still count as overdue. That's exactly the bug in the reference answer, because the original model has no return-date column.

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

**11. Delete books priced under 10.**

```sql
DELETE FROM book
WHERE price < 10
  AND NOT EXISTS (SELECT 1 FROM loan l WHERE l.book_id = book.book_id);
```

:::tradeoff[Deleting rows that have history: skip, delete the history, or soft delete]{level=mid}
A plain `DELETE FROM book WHERE price < 10` **fails on the FK** if the book has ever been lent (in the sample data, "Little Lantern" at 8.5 is currently on loan). You have three options: skip books with history (as above), delete the loan history first (losing audit data, not recommended), or soft delete (`is_active = 0`). For a library I'd soft delete. The right question to ask whoever wrote the requirement is what "delete" actually means.
:::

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

A non-correlated subquery runs only once.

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

**21. Total number of books published by the publishers.**

The wording is ambiguous. If it's a single number, `SELECT COUNT(*) FROM book;`. I read it as "books per publisher plus a grand total":

```sql
SELECT COALESCE(p.name, 'TOTAL') AS publisher, COUNT(*) AS book_count
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
GROUP BY p.name WITH ROLLUP;
```

:::til[`WITH ROLLUP` adds a total row; `GROUPING()` tells it apart from real NULLs]{level=mid}
`WITH ROLLUP` adds a grand-total row (with the group column set to NULL). PostgreSQL writes it as `GROUP BY ROLLUP (p.name)`. Note that `COALESCE` gets confused if the group column has real NULLs; use `GROUPING(p.name)` to tell them apart.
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

:::pitfall[Wrapping a column in a function makes the predicate non-sargable]{level=mid}
Write the condition as `due_date < <constant>` rather than `DATEDIFF(...) > 7`. Wrapping the column in a function prevents using an index on `due_date` (the predicate is no longer **sargable**), while comparing the bare column to a precomputed constant can use one.
:::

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

:::pitfall[Counting "today": condition in `ON`, a half-open range, and the time zone]{level=mid}
When counting the slips each staff member issued "today" with `employee LEFT JOIN loan`, three things are easy to get wrong:

- The date condition is in `ON` (not `WHERE`) so staff who issued nothing still show up with 0.
- A half-open range `[today, tomorrow)` instead of `DATE(date_out) = CURRENT_DATE` lets the `(emp_id, date_out)` index be used.
- "Today" in which time zone? `CURRENT_DATE` uses the MySQL session time zone. If the server runs in UTC and the library is in Vietnam (UTC+7), anything between midnight and 7 a.m. lands on the previous day. Compute the day boundaries in the application using the business time zone and pass them in as parameters.
:::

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

"The average price of all books" is the average of the whole table, not of Hanoi books, so the subquery doesn't filter by city. If the brief meant the Hanoi-only average, the subquery would need the same join and city filter. Another point to clarify with the requirement's author.

## 7. What a senior would add before production

The solution above is correct for the brief, but a real library system has to survive years of data and many concurrent users. These are the points I'd raise when reviewing this schema.

### 7.1. Returning a book and charging the penalty in one statement

The naive version: load the loan into Java, compute the days overdue, set `returnedAt` and `penalty`, then save. Two librarians clicking "return" at once (or one person double-clicking) run two read-modify-write cycles. Fold it into one conditional `UPDATE`:

```sql
UPDATE loan
SET returned_at = NOW(),
    penalty     = GREATEST(DATEDIFF(NOW(), due_date), 0) * 0.500   -- 0.5 per day late
WHERE invoice_no = 1003
  AND returned_at IS NULL;
```

:::pitfall[Returning a book twice: without `returned_at IS NULL` the return date and penalty get overwritten]{level=mid}
`UPDATE loan SET returned_at = NOW(), penalty = ... WHERE invoice_no = ?` without `AND returned_at IS NULL` also succeeds on the second click, overwriting the real return date with a later one and adding to the penalty. That extra condition turns the statement into a **compare-and-set**: the first call updates 1 row, any later call updates 0. The application checks the affected-row count (`executeUpdate()` returns 0) and reports "this loan has already been returned" instead of a generic error. It's also what makes "return a book" idempotent.
:::

### 7.2. Indexes for the hot queries

The queries a real library runs most are "overdue loans" (#7, #27), "books member X currently has" and "today's slips" (#28). The `idx_loan_emp_date (emp_id, date_out)` index already serves #28. For the overdue query I'd add:

```sql
CREATE INDEX idx_loan_open_due ON loan (returned_at, due_date);
```

MySQL treats `returned_at IS NULL` as an equality on the first column, so `due_date < ?` can still use a range scan on the second. PostgreSQL does it more neatly with a partial index `ON loan (due_date) WHERE returned_at IS NULL`, which holds only open loans and is therefore far smaller. How to check this with `EXPLAIN` is covered in [indexes and query performance](/en/posts/database-phan-3).

### 7.3. Natural key or surrogate key

:::tradeoff[`card_no` as the primary key, or a `BIGINT` surrogate key]{level=senior}
The brief makes the `VARCHAR(5)` card number the primary key of `member` (a natural key). Pros: no extra column, and the data is easy to read. Cons: a card number is business data and will change one day (lost card, reissue, a switch to 8 characters). Changing a PK means updating every FK in `loan` and every external system that stored it. In InnoDB every secondary index also carries the PK, so a long PK makes every index bigger. The safer choice: `id BIGINT AUTO_INCREMENT PRIMARY KEY` (a surrogate that never changes) plus `UNIQUE (card_no)` to keep the business rule. Keep a natural key only when it's truly immutable (ISO country codes, currency codes).
:::

### 7.4. Data that grows over time

The `loan` table only ever grows. After a few years, closed loans make up almost all of it but are rarely read. Two common approaches: a batch job that moves loans closed more than N years ago into `loan_archive`, or partitioning by `date_out` so an old partition can be dropped in one statement. Note that MySQL doesn't support foreign keys on partitioned tables, so partitioning is a decision with a cost that you want to make before the schema is set.

## Interview questions

### Junior

:::interview[Why does query #19 use `LEFT JOIN` and `COUNT(l.invoice_no)` rather than `COUNT(*)`?]{level=junior}
`LEFT JOIN` keeps members who've never borrowed anything, with the `loan` columns set to NULL. `COUNT(*)` counts rows, so such a member would still count as 1. `COUNT(l.invoice_no)` counts only non-NULL values, so it correctly gives 0.
:::

:::interview[In query #25 the genre condition is in `WHERE` but the count threshold is in `HAVING`. Why?]{level=junior}
`WHERE` filters individual rows **before** grouping, so filtering the genre there is both correct and reduces the rows to group. `HAVING` filters **after** grouping and is the only place you can use an aggregate like `COUNT(*) >= 2`. Putting the genre condition in `HAVING` is either a syntax error (the column isn't grouped) or slower.
:::

### Mid

:::interview[How do you guarantee "at most one open loan per book" in the database?]{level=mid}
PostgreSQL: a partial unique index, `UNIQUE (book_id) WHERE returned_at IS NULL`. MySQL: a generated column equal to `book_id` while the loan is open and NULL afterwards, with a unique key on it (unique allows many NULLs). An application-only check isn't enough because of races between concurrent requests.
:::

:::interview[We already validate in Java. Do we still need `NOT NULL`, `CHECK` and FKs in the database?]{level=mid}
Yes. The database is the last gate that **every** write path goes through: migration scripts, batch jobs, another service, someone running SQL by hand. Java validation only protects the path through that code, and check-then-act isn't safe under concurrency. Database constraints are cheap, always enforced, and act as living documentation of the business rules. Application validation is still needed to give users friendly errors; the two layers complement each other.
:::

### Senior

:::interview[The `loan` table reaches 50 million rows and the "overdue loans" screen keeps getting slower. What do you do?]{level=senior}
First run `EXPLAIN` to see whether it's a full scan. The query filters on `returned_at IS NULL AND due_date < ?`, so add an index on `(returned_at, due_date)` in MySQL or a partial index on `(due_date) WHERE returned_at IS NULL` in PostgreSQL; open loans are a small fraction, so the index stays compact. Next, use keyset pagination instead of `OFFSET` if the list is long. Longer term, archive long-closed loans into a separate table so the hot table shrinks. If aggregate reports are still heavy, move them to a read replica or a warehouse rather than running them on the primary.
:::

:::interview[The brief is ambiguous ("delete books", "not late"). What do you do?]{level=senior}
Don't guess and code. Write down the possible readings and the consequence of each (a hard delete loses loan history and hits the FK; does "not late" include open loans that aren't due yet?), propose a default with a reason, and confirm it with whoever owns the requirement. Turn the agreed answer into a test case or put it in the spec so nobody has to ask again. For data, the safe default is not losing information: soft delete rather than hard delete.
:::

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

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
