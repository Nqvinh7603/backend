---
title: "Databases (part 2): Normalization from 1NF to 5NF and a library system exercise"
description: "Functional dependencies, the normal forms from 1NF to 5NF, when to denormalize, and designing then querying a library management database with 30 SQL queries."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [normalization, functional-dependency, normal-forms, denormalization, partial-unique-index, sargable]
---

[Part 1](/en/posts/database) covered tables, relationships and writing queries. This part tackles a harder question: **how do you split data into tables correctly?** Get it wrong and the same fact lives in several places, you update one and forget the others, and some facts can't be stored at all until some unrelated fact exists. Normalization is the set of rules that prevents that. The second half is a big exercise: designing and querying a database for a library.

Dialect: MySQL 8. Every query in this post was run on MySQL 8.4.

## 1. Why normalize: three kinds of anomaly

Take an "everything in one table" design for orders:

| order_id | customer_name | customer_phone | product_id | product_name | qty |
| --- | --- | --- | --- | --- | --- |
| 1 | Lan | 0901 | P1 | Keyboard | 1 |
| 1 | Lan | 0901 | P2 | Mouse | 2 |
| 2 | Lan | 0901 | P1 | Keyboard | 1 |

Three problems show up straight away:

- **Update anomaly:** Lan changes her phone number and you have to update 3 rows. Miss one and the data contradicts itself.
- **Insert anomaly:** you want to add a new product, "Monitor", that nobody has bought yet, but there's no `order_id` to put in the row.
- **Delete anomaly:** if Mouse only appears in order 1, deleting order 1 also deletes the fact that "product P2 is called Mouse". Likewise, deleting all of a customer's orders loses their phone number.

Normalization is the process of splitting tables so that **every fact is stored in exactly one place**, cutting redundancy and keeping updates safe.

### The foundation: functional dependencies

A **functional dependency** `A → B` means: if you know A, you can determine **exactly one** value of B. For example `product_id → product_name`, `zip_code → city`.

A few more terms:

- **Superkey:** a set of columns that uniquely identifies a row.
- **Candidate key:** a minimal superkey (remove any column and it stops being one). The PK is the candidate key you pick.
- **Prime attribute:** a column that's part of some candidate key.

Every normal form is a rule about *what is allowed to determine what*.

```mermaid
flowchart LR
  N1["1NF<br/>atomic values"] --> N2["2NF<br/>no partial<br/>dependency"] --> N3["3NF<br/>no transitive<br/>dependency"] --> BC["BCNF<br/>every determinant<br/>is a candidate key"] --> N4["4NF<br/>no independent<br/>multivalued deps"] --> N5["5NF<br/>no remaining<br/>join dependency"]
```

Each normal form includes the previous one. In practice, **3NF/BCNF** is enough for most OLTP systems. You'll rarely think about 4NF and 5NF, but senior interviews sometimes ask.

## 2. 1NF: one atomic value per cell

**Definition:** a table is in 1NF when every cell holds **a single, indivisible (atomic) value**, there are no repeating groups, and every row can be identified by a key.

A violation: a user with several phone numbers crammed into one cell:

| user_id | name | phones |
| --- | --- | --- |
| 1 | Minh | 0901111111, 0902222222 |

Or the "repeating group" version with `phone1`, `phone2`, `phone3`, which also breaks the spirit of 1NF: what about someone with four numbers? And finding "who has 0902..." means `OR`-ing three columns.

The fix: move it to a child table.

```sql
CREATE TABLE app_user (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE user_phone (
  user_id BIGINT      NOT NULL,
  phone   VARCHAR(15) NOT NULL,
  PRIMARY KEY (user_id, phone),
  KEY idx_phone (phone),
  FOREIGN KEY (user_id) REFERENCES app_user(id)
);
```

:::tradeoff[JSON/array column vs a child table]{level=mid}
The senior take: "atomic" is relative to **how you query it**. An `address` string column is atomic if you only ever print it, but not if you need to filter by province. A `JSON` column or a PostgreSQL array technically breaks 1NF, but it's reasonable when the data is always read and written as a whole (say, UI settings). Don't use them when you need constraints, joins, or searches on individual elements.
:::

## 3. 2NF: no dependency on part of the key

**Definition:** a table is in 2NF when it's in 1NF and **every non-key column depends on the whole primary key**, not just part of it. 2NF only matters when the key has several columns (a composite key). A 1NF table with a single-column PK is automatically in 2NF.

My example: an order-lines table with PK `(order_id, product_id)`:

| order_id | product_id | qty | product_name | unit_price_now |
| --- | --- | --- | --- | --- |
| 10 | P1 | 1 | Keyboard | 1290000 |
| 11 | P1 | 3 | Keyboard | 1290000 |

- `qty` depends on **all** of `(order_id, product_id)`: fine for 2NF.
- `product_name` depends only on `product_id`, part of the key: **a 2NF violation**. The product name is repeated in every order.

The fix: a separate `product(product_id, product_name, unit_price)`; `order_item` keeps only `order_id, product_id, qty`.

The slides use the same idea: an employee table keyed by (employee number, department id), because employee numbers are only unique within a department. The employee's name depends on the whole key, but the department name depends only on the department id, so the department goes into its own table.

:::pitfall[The purchase price in `order_item` is not a 2NF violation]{level=mid}
The **price at the time of purchase** (`unit_price` in `order_item`) is *not* a 2NF violation. It's a different fact: "order 10 bought P1 at price X". It depends on the whole key, and you must keep it because product prices change. Telling "duplicated data" apart from "a historical snapshot" shows you understand the business.
:::

## 4. 3NF: no transitive dependencies

**Definition:** a table is in 3NF when it's in 2NF and **no non-key column depends transitively on the primary key**, i.e. there's no chain `PK → X → Y` where X isn't a key.

An example in the spirit of the slides: an employee table that stores a postcode, city and province:

| emp_id | name | zip | city | province |
| --- | --- | --- | --- | --- |
| 1 | Hai | 700000 | Thu Duc | HCMC |
| 2 | Nga | 700000 | Thu Duc | HCMC |

`emp_id → zip` and `zip → city, province`. So `city` and `province` depend on `emp_id` transitively, via `zip`. Renaming a city means updating every employee who lives there.

The fix: split out `zip_code(zip, city, province)`; keep `employee(emp_id, name, zip)`.

The classic mnemonic for 3NF: *every non-key column must describe "the key, the whole key, and nothing but the key"*. "The key" is 1NF, "the whole key" is 2NF, "nothing but the key" is 3NF.

## 5. BCNF: what the slides leave out

**Definition:** for **every** non-trivial functional dependency `X → Y`, X must be a superkey. 3NF has one exception (it allows `X → Y` if Y is a prime attribute); BCNF removes it.

Example: a table `(student, subject, teacher)` with the rules "each teacher teaches only one subject" and "each student takes each subject with one teacher". Candidate keys: `(student, subject)` and `(student, teacher)`. There's a dependency `teacher → subject`, but `teacher` isn't a superkey. So the table is in 3NF (because `subject` is a prime attribute) but **not BCNF**. The consequence: "teacher X teaches subject Y" is repeated for every student.

:::tradeoff[Stop at 3NF or decompose to BCNF]{level=senior}
A table `(student, subject, teacher)` with the rule "each teacher teaches only one subject" (`teacher → subject`) is in 3NF but not BCNF, so "teacher X teaches subject Y" is repeated for every student. Decomposing to BCNF: `teacher_subject(teacher PK, subject)` and `student_teacher(student, teacher)`. The price is that "one teacher per subject per student" can no longer be enforced with a simple unique constraint. That's why people sometimes stop at 3NF.
:::

## 6. 4NF: multivalued dependencies

A **multivalued dependency** `A ↠ B`: each value of A is associated with a **set** of B values, and that set is **independent** of the remaining columns. A table is in **4NF** when it's in BCNF and has no non-trivial multivalued dependency whose left side isn't a superkey.

(The slides say "4NF = 3NF + no multivalued dependencies". Formally the prerequisite is BCNF. The slides' explanation of multivalued dependencies is also a bit muddled; the essential point is **two mutually independent sets of values** attached to the same key.)

My example: an employee has several skills and speaks several languages, and the two have nothing to do with each other:

| emp | skill | language |
| --- | --- | --- |
| Hai | Java | English |
| Hai | Java | Japanese |
| Hai | SQL | English |
| Hai | SQL | Japanese |

The PK is all three columns, so it's in BCNF. But to avoid implying something false (that Hai only speaks Japanese while doing SQL), you're forced to store the **Cartesian product** of skills × languages. Adding one skill adds N rows. `emp ↠ skill` and `emp ↠ language` are two independent multivalued dependencies.

The fix: `employee_skill(emp, skill)` and `employee_language(emp, language)`.

The slides' example has exactly the same shape: students, courses and hobbies, where a student's courses and hobbies are independent, so it's split into two tables.

In practice you usually get 4NF "for free" if you model each many-to-many relationship with its own junction table. 4NF violations tend to appear when someone tries to merge two junction tables into one.

## 7. 5NF: join dependencies

**Definition:** a table is in **5NF** (Project-Join Normal Form) when it's in 4NF and every **join dependency** is implied by the candidate keys. In plain words: if you can split the table into smaller tables and join them back to get **exactly the original table (no rows lost, none added)**, and that split doesn't follow from the keys, the table isn't in 5NF yet. Conversely, a table is in 5NF when it can't be split further without losing information.

My example: agents selling products for companies, with the business rule "**if** agent A represents company C, **and** A sells product type P, **and** C makes P, **then** A sells P for C".

| agent | company | product |
| --- | --- | --- |
| A1 | Sony | TV |
| A1 | Sony | Camera |
| A1 | Canon | Camera |

Given that rule, the three-column table is just the join of three two-column tables: `agent_company`, `agent_product`, `company_product`. Stored as three columns, every time A1 picks up a new company you have to work out and insert every combination by hand, which is error-prone. Stored as three tables, each fact is written exactly once.

:::pitfall[Splitting a three-column table for 5NF without the cyclic rule creates spurious rows]{level=senior}
A table `(agent, company, product)` can be split into three two-column tables `agent_company`, `agent_product`, `company_product` only under the cyclic rule "if A represents C, A sells P and C makes P, then A sells P for C". Without that rule (A1 sells only *specific* combinations), splitting into three tables and joining back produces fake rows (spurious tuples). In that case the three-column table is already in 5NF and **must not** be split. 5NF depends on **business rules**; you can't tell by looking at the data.
:::

The slides' example (subject, teacher and semester, where all three together make one valid fact) illustrates this: the key is all three columns, and the question "next semester John doesn't know which subjects he'll teach yet, so how do we store that?" shows that "John can teach subject X" and "John teaches in semester 3" are separate facts, so they belong in separate two-column tables.

## 8. Denormalization: when to break the rules

:::tradeoff[Normalize or denormalize]{level=senior}
Normalization optimizes for **writing correctly**. Reads may need many joins. Real systems often deliberately **denormalize** in a few places:

| Technique | Example | The cost |
| --- | --- | --- |
| Stored counters/totals | `post.comment_count` | Must be kept in sync; concurrent writes go wrong easily (use an atomic `UPDATE ... SET c = c + 1`) |
| Copying a column to avoid a join | `order.customer_name` | Can drift when the customer renames. Fine if it means "name at the time of ordering" |
| Materialized views / reporting tables | Revenue per day | Stale data; needs a refresh job |
| A separate read model (CQRS), search index | Pushing to Elasticsearch | Eventual consistency; needs syncing via outbox/CDC |
| Star schema for OLAP | Fact + dimension tables | Not for OLTP |

My rules of thumb:

1. **Design normalized first (3NF/BCNF)** and only denormalize with concrete numbers: which query is slow, by how much, at what load.
2. Every copy needs **one source of truth** and an explicit sync mechanism (trigger, same transaction, events).
3. Write down why, in the migration or an ADR, so the next person doesn't "fix it back to normal form" and kill performance.
:::

## Exercises

### Exercise 1: Which normal form is this?

The slides have five picture-based quizzes asking "which normal form is this table in?". I wrote five similar tables of my own to practise.

**(a)** `course(course_id PK, title, tags)` with `tags = 'java,spring,backend'`.

<details><summary>Answer</summary>

Not even **1NF**: `tags` holds multiple values. Split into `course_tag(course_id, tag)`.
</details>

**(b)** `enrollment(student_id, course_id, enrolled_at, course_title)`, PK `(student_id, course_id)`.

<details><summary>Answer</summary>

1NF but **not 2NF**: `course_title` depends only on `course_id`, part of the key. Move `course_title` back to `course`.
</details>

**(c)** `order(order_id PK, customer_id, customer_email, total)`.

<details><summary>Answer</summary>

2NF (single-column PK) but **not 3NF**: `order_id → customer_id → customer_email` is transitive. The email belongs in `customer`. Exception: if it means "the email that receives *this order's* invoice", it's a legitimate attribute of the order.
</details>

**(d)** `class_room(student, subject, teacher)` where each teacher teaches one subject, PK `(student, subject)`.

<details><summary>Answer</summary>

**3NF** but **not BCNF**: `teacher → subject` while `teacher` isn't a superkey. Split into `teacher_subject(teacher, subject)` + `student_teacher(student, teacher)`.
</details>

**(e)** `restaurant(restaurant, dish, delivery_area)`, where a restaurant's dishes and delivery areas are independent; PK is all three columns.

<details><summary>Answer</summary>

BCNF but **not 4NF**: `restaurant ↠ dish` and `restaurant ↠ delivery_area` are two independent multivalued dependencies. Split into `restaurant_dish` and `restaurant_area`.
</details>

### Exercise 2: Library management system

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

#### Analyse and fix the brief before writing code

This is a step a senior engineer should take with every requirement: **check that the model can actually answer the business questions**.

1. **No actual return date.** The brief asks about "books borrowed but not yet returned" and "slips that weren't late", but nothing records whether a book came back. I add `returned_at DATETIME NULL` (NULL = not returned yet).

:::til[MySQL has no partial index: emulate it with a generated column + UNIQUE]{level=mid}
**"A book can only be borrowed by one member".** The reference solution implements this as `UNIQUE(book_id)` on the loan table, which means each book can **only ever be borrowed once in its lifetime**. That makes no sense. The real rule is "at any time there's at most one *open* loan per book". MySQL has no partial indexes, so I use a generated column plus a unique key: `open_book_id` equals `book_id` while the loan is open and `NULL` once returned. MySQL allows many NULLs in a unique index, so only open loans are checked. PostgreSQL makes this a one-liner: `CREATE UNIQUE INDEX ... ON loan(book_id) WHERE returned_at IS NULL`.
:::

3. The "Book 1-1 Loan" relationship in the reference solution therefore becomes **Book 1-n Loan** (over time), with at most one open loan.
4. Date out and due date should be `NOT NULL`. The reference solution leaves them nullable and is missing the `CHECK (penalty >= 0)` the brief asks for.
5. Book genre: `CHECK ... IN (...)` works (MySQL ≥ 8.0.16). If genres change often, a `book_type` lookup table with an FK is better, because adding a genre then doesn't need an `ALTER TABLE`.

#### ERD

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

#### Creating the tables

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

This constraint matters more than any `if` in your Java code. If two librarians click "lend" at the same moment, an application-level check-then-insert will let both through; a unique index won't (see race conditions in [part 3](/en/posts/database-phan-3)).
:::

#### Sample data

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

#### The 30 queries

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

## Interview questions

### Junior

:::interview[What is normalization and why do we do it?]{level=junior}
It's organizing tables so that each fact is stored once, based on functional dependencies. The goal is to reduce redundancy and avoid update/insert/delete anomalies, so the data can't contradict itself when it changes.
:::

:::interview[State 1NF, 2NF and 3NF in one sentence each.]{level=junior}
1NF: one atomic value per cell, no repeating groups. 2NF: 1NF plus every non-key column depends on the *whole* key, not part of it. 3NF: 2NF plus no non-key column depends on the key transitively through another non-key column.
:::

:::interview[Can a table with a single-column PK violate 2NF?]{level=junior}
No. A partial dependency needs a key of two or more columns. A 1NF table with a single-column PK is automatically in 2NF, though it can still violate 3NF.
:::

:::interview[What's wrong with storing tags as "a,b,c" in one column?]{level=junior}
It breaks 1NF. You can't put an FK or uniqueness on individual tags, searching by tag needs `LIKE '%b%'` (no index, and it also matches "bb"), and adding or removing a tag means parsing strings. Use an `item_tag(item_id, tag)` table.
:::

### Mid

:::interview[How does 3NF differ from BCNF? Give an example.]{level=mid}
BCNF requires every determinant (left side of a functional dependency) to be a superkey. 3NF makes an exception when the right side is a prime attribute. Example: `(student, subject, teacher)` with `teacher → subject` is in 3NF because `subject` belongs to the key `(student, subject)`, but not in BCNF because `teacher` isn't a superkey.
:::

:::interview[What is a multivalued dependency, and when is 4NF violated?]{level=mid}
`A ↠ B` holds when each A maps to a set of B values that's independent of the other columns. 4NF is violated when one table holds two independent sets for the same key (employee × skill × language), forcing you to store the Cartesian product. The fix is one table per set.
:::

:::interview[Is storing `unit_price` in `order_item` denormalization?]{level=mid}
No, if it means "the price at purchase time". That's a historical fact that depends on the order line, different from the current price in `product`. If you don't store it, changing a product's price corrupts every old invoice.
:::

:::interview[How do you guarantee "at most one open loan per book" in the database?]{level=mid}
PostgreSQL: a partial unique index, `UNIQUE (book_id) WHERE returned_at IS NULL`. MySQL: a generated column equal to `book_id` while the loan is open and NULL afterwards, with a unique key on it (unique allows many NULLs). An application-only check isn't enough because of races between concurrent requests.
:::

### Senior

:::interview[When do you deliberately denormalize, and how do you keep the data correct?]{level=senior}
When measurements show joins or aggregates are the bottleneck on a hot read path (e.g. counting comments every time a feed loads). The copy needs one source of truth and an explicit sync mechanism: update it in the same transaction with an atomic increment (`SET c = c + 1`), or asynchronously via outbox/CDC if eventual consistency is acceptable. Add a periodic reconciliation job to fix drift, and document the decision.
:::

:::interview[Does 5NF matter in practice?]{level=senior}
Rarely. It only comes up with cyclic business rules (if A–B, B–C and C–A all hold, then A–B–C holds). The practical lesson: splitting a three-way table into three two-way tables is only correct if that rule really exists; otherwise joining back produces spurious rows. The decision must come from the business rules, not from sample data.
:::

:::interview[How does a normalized OLTP schema differ from a reporting/OLAP schema?]{level=senior}
OLTP: many small writes that must be correct, so normalize to 3NF/BCNF and index for point queries. OLAP: big scans, few writes, so use a star/snowflake schema (fact table plus denormalized dimensions), usually in a columnar store in a separate warehouse fed by ETL/CDC. Mixing both workloads on one database lets heavy reports steal locks and I/O from transactions.
:::

## Useful phrases for interviews

- "Before normalizing, I'd list the functional dependencies, because every normal form is defined in terms of them."
- "This column depends on only part of the composite key, so it violates second normal form."
- "City depends on the key only through the zip code, which is a transitive dependency, so I'd move it to its own table."
- "I usually aim for third normal form or BCNF and denormalize only when I can point to a measured bottleneck."
- "That's not redundancy; it's a historical snapshot of the price at the time of purchase."
- "The requirement is ambiguous here, so I'd confirm with the product owner whether 'delete' means a hard or a soft delete."
- "I'd enforce that invariant with a partial unique index rather than relying on a check in the service layer."
- "Every denormalized copy needs a single source of truth and a clear way to keep it in sync."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
