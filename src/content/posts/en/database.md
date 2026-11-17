---
title: "Databases (part 1): Tables, SQL, ERDs, JOINs and GROUP BY"
description: "From why we need a database at all to designing an ERD, modelling 1-1, 1-n and n-n relationships, writing JOINs, GROUP BY and HAVING, and understanding the logical order a query runs in."
date: 2026-11-17
area: database
level: junior
kind: concept
series: backend-fundamentals
tags: [primary-key, foreign-key, erd, join, group-by, null-handling]
---

Almost every backend boils down to one job: store data correctly, read it back quickly, and keep it intact when many requests touch it at once. That is exactly what a database is for. This is part 1 of my database notes:

- **Part 1 (this post):** what a database is, tables, data types, primary keys, SQL commands, ERDs, 1-1/1-n/n-n relationships, JOINs, GROUP BY/HAVING, and the logical execution order of SQL.
- **[Part 2](/en/posts/database-phan-2):** normalization from 1NF to 5NF, when to denormalize, and a big "library management system" exercise with 30 queries.
- **[Part 3](/en/posts/database-phan-3):** indexes (B+trees, composite, covering, EXPLAIN), transactions, isolation levels, locking/MVCC, N+1, pagination and soft delete.

All examples use **MySQL 8** (InnoDB), since that's what the course uses. Where PostgreSQL behaves differently in a way that matters, I call it out.

## 1. Why not just use files?

Before databases, data lived in files: CSVs, text files, home-grown binary formats. That's quick to start with, but you soon hit these problems:

| Problem | Concrete example |
| --- | --- |
| **Data redundancy** | The customer's address is copied into the orders file, the invoices file and the shipping file. |
| **Data inconsistency** | The customer moves; you update one file and forget another, and now they disagree. |
| **Difficult data access** | "Find every order over 1M in March" means writing code that reads and filters every line yourself. |
| **Weak security** | Permissions only work at file level: if you can read the file you can read everything. You can't say "show the name column but hide salary". |
| **Difficult concurrent access** | Two processes write the same file and one overwrites the other's lines. |

One more point the slides skip: a file system has **no transactions**. If your program dies halfway through writing two files, you're left with half new and half old data. A database gives you ACID guarantees (part 3) so that can't happen.

## 2. Data, database, DBMS

- **Data:** the raw information you need to keep: numbers, text, images, audio...
- **Database:** a collection of data organized in a particular structure (tables, JSON documents, key-value pairs, graphs...) so it can be stored, organized and accessed efficiently.
- **DBMS** (Database Management System): the software that manages a database. It:
  - defines how data is organized (MySQL uses tables, MongoDB uses JSON/BSON documents);
  - provides a query language (SQL for relational systems) to insert, update, delete and read;
  - handles permissions, concurrency, backup and recovery, and logging so it survives crashes.

Popular ones: MySQL, PostgreSQL, Microsoft SQL Server, Oracle (relational); MongoDB (document); Redis (key-value).

> People say "database" when they mean the DBMS. In an interview it's worth being precise: *MySQL is a DBMS; `shop_db` is a database running on it.*

### A short history

| Year | Event |
| --- | --- |
| ~3000 BC | People recorded things like medical prescriptions on clay and stone tablets: the first "database" in the broadest sense. |
| 1938 | The first programmable computer. |
| 1961–1964 | The term *file system* appears. |
| 1970 | Edgar F. (Ted) Codd at IBM publishes the **relational model**; IBM builds SEQUEL, the ancestor of SQL. |
| 1979 | Oracle, the first commercial RDBMS. |
| 1995 | MySQL launches (named after "My", co-founder Monty Widenius's daughter). |
| 1998 | Carlo Strozzi coins "NoSQL" (originally for a relational database that didn't use SQL; the "non-relational" meaning caught on around 2009). |

The slides say "Tone tables" for 3000 BC; they mean *stone/clay tablets*.

## 3. How is data stored?

### 3.1. Tables, rows, columns

- A **table** is a structured collection of related data, a bit like an Excel sheet.
- A **column** is an attribute with a name and a fixed data type.
- A **row** (record) is one actual entry.
- A relational database is, at heart, a set of tables linked to each other.

Unlike Excel, the DBMS **enforces** column types and constraints (NOT NULL, UNIQUE, CHECK, FOREIGN KEY), and gives you indexes and transactions.

### 3.2. Common data types (MySQL)

| Group | Types | Practical notes |
| --- | --- | --- |
| Integers | `TINYINT`, `INT`, `BIGINT` | Use `BIGINT` for ids of big tables from day one; migrating `INT` to `BIGINT` on a 100M-row table is painful. |
| Exact decimals | `DECIMAL(p, s)` | **Mandatory for money.** `DECIMAL(12,2)`: 12 digits in total, 2 after the point. |
| Floating point | `FLOAT`, `DOUBLE` | Binary rounding errors (0.1 + 0.2 ≠ 0.3). Never for money. |
| Strings | `CHAR(n)`, `VARCHAR(n)`, `TEXT` | `CHAR` is fixed-length (country code `CHAR(2)`), `VARCHAR` is variable-length. |
| Date/time | `DATE`, `DATETIME`, `TIMESTAMP` | MySQL's `TIMESTAMP` is stored in UTC and converted to the session time zone, but only goes up to 2038. `DATETIME` has no time zone. |
| Boolean | `BOOLEAN` | In MySQL it's an alias for `TINYINT(1)`. PostgreSQL has a real `boolean`. |
| Semi-structured | `JSON` | Convenient, but harder to constrain and index than normal columns. |

PostgreSQL differences worth knowing: it has `timestamptz`, `uuid`, `jsonb` and arrays, and `TEXT` is no slower than `VARCHAR`.

### 3.3. Primary key

The problem: a table has two identical rows `("Trang", 25)`. How do you update or delete exactly one of them?

The fix: add a column (or a combination of columns) whose value is **unique and never NULL** for each row: the **primary key**.

```sql
CREATE TABLE person (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  age  INT
);
```

Going beyond the slides:

:::tradeoff[Natural vs surrogate primary key]{level=junior}
**Natural vs surrogate keys.** A natural key has business meaning (national ID, email). A surrogate key is a generated id with no meaning. In practice, use a surrogate primary key and put a `UNIQUE` constraint on the natural key, because natural keys tend to be "immutable until they aren't" (users change their email).
:::

:::pitfall[Random UUID v4 primary keys fragment InnoDB's clustered index]{level=mid}
**In InnoDB the primary key *is* the clustered index**: the whole row lives in the leaves of a B+tree ordered by the PK. So the PK should be short and increasing. A random UUID v4 as the PK makes inserts land anywhere in the tree, causing page splits and fragmentation. If you need UUIDs, use UUID v7 or ULID (time-ordered) stored as `BINARY(16)`. More in [part 3](/en/posts/database-phan-3).
:::

- The slides use `id VARCHAR(50)` as the PK. It works, but a long string PK bloats every secondary index, because every InnoDB secondary index stores a copy of the PK.

## 4. Talking to the data: SQL

**SQL** (Structured Query Language) is the standard language for nearly every relational DBMS. Think of it as the interpreter between you and the data. Its strengths: it's **standardized** (ANSI/ISO SQL, learn once, use on many systems) and **readable**. Even more important: SQL is **declarative**. You describe *what* you want; *how* to get it (which index, which join order) is the query optimizer's job.

### 4.1. Command groups

| Group | Commands | Purpose |
| --- | --- | --- |
| DDL (Data Definition) | `CREATE`, `ALTER`, `DROP`, `TRUNCATE` | Define structure |
| DML (Data Manipulation) | `INSERT`, `UPDATE`, `DELETE` | Change data |
| DQL (Data Query) | `SELECT` | Read data |
| DCL (Data Control) | `GRANT`, `REVOKE` | Permissions |
| TCL (Transaction Control) | `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` | Manage transactions |

:::til[MySQL DDL commits implicitly; PostgreSQL DDL is transactional]{level=mid}
In MySQL, DDL (`CREATE`, `ALTER`, `DROP`...) causes an implicit commit of the open transaction, so you can't roll back an `ALTER TABLE`. PostgreSQL supports transactional DDL: an `ALTER TABLE` inside a transaction can be rolled back, which is very handy for migrations.
:::

### 4.2. Creating a table and CRUD

```sql
CREATE TABLE product (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  sku        VARCHAR(32)   NOT NULL UNIQUE,
  name       VARCHAR(200)  NOT NULL,
  price      DECIMAL(12,2) NOT NULL CHECK (price >= 0),
  category   VARCHAR(50),
  created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO product (sku, name, price, category)
VALUES ('KB-01', 'Mechanical keyboard', 1290000, 'accessory'),
       ('MS-02', 'Wireless mouse',       390000, 'accessory');

SELECT id, name, price FROM product WHERE category = 'accessory';

UPDATE product SET price = 1190000 WHERE sku = 'KB-01';

DELETE FROM product WHERE sku = 'MS-02';

ALTER TABLE product ADD COLUMN stock INT NOT NULL DEFAULT 0;
ALTER TABLE product DROP COLUMN category;

DROP TABLE product;   -- removes both structure and data
```

Two classic traps:

:::pitfall[`UPDATE`/`DELETE` without `WHERE` hits the whole table]{level=junior}
**`UPDATE`/`DELETE` without `WHERE`** hits the whole table. The MySQL client has `--safe-updates` to block it. In production code, always check the affected row count.
:::

:::tradeoff[`DELETE` vs `TRUNCATE` vs `DROP`]{level=junior}
**`DELETE` vs `TRUNCATE` vs `DROP`:** `DELETE` removes rows one by one, is logged, can be rolled back and fires triggers. `TRUNCATE` wipes everything fast by recreating the table, resets `AUTO_INCREMENT`, and can't be rolled back in MySQL. `DROP` removes the table itself. Need a condition or a rollback: `DELETE`; empty a large table (e.g. a staging table): `TRUNCATE`; get rid of the table: `DROP`.
:::

:::til[MySQL only enforces `CHECK` constraints from 8.0.16]{level=mid}
In MySQL, `CHECK` constraints (e.g. `CHECK (price >= 0)`) are only actually enforced from **MySQL 8.0.16**. Older versions parse them and silently ignore them, so bad data still gets in.
:::

### 4.3. Filtering, sorting, aggregating

```sql
SELECT DISTINCT category FROM product;                       -- unique values
SELECT COUNT(*), SUM(price), AVG(price), MIN(price), MAX(price) FROM product;
SELECT * FROM product WHERE name LIKE 'Wire%';               -- starts with "Wire"
SELECT * FROM product WHERE category IN ('accessory', 'laptop');
SELECT * FROM product WHERE price BETWEEN 100000 AND 500000;
SELECT * FROM product WHERE category IS NULL;                -- NOT "= NULL"
SELECT * FROM product WHERE price > 500000 AND NOT (category = 'laptop');
SELECT * FROM product ORDER BY price DESC, id ASC LIMIT 10;
```

Things to understand rather than just memorize:

- **NULL means "unknown", not 0 or an empty string.** `NULL = NULL` yields `NULL` (not TRUE), so you need `IS NULL`. SQL uses three-valued logic: TRUE, FALSE, UNKNOWN. `WHERE` keeps only TRUE rows.

:::pitfall[`NOT IN` returns nothing if the subquery contains a NULL]{level=junior}
`WHERE id NOT IN (SELECT x FROM t)` returns **nothing** if the subquery yields even a single NULL, because `id <> NULL` is UNKNOWN (SQL's three-valued logic) and `WHERE` keeps only TRUE rows. `NOT EXISTS` or `LEFT JOIN ... WHERE right.id IS NULL` is safer.
:::

- **Aggregates ignore NULL:** `COUNT(col)` counts only non-NULL values; `COUNT(*)` counts every row. `AVG(score)` divides by the number of rows that have a score, not the total row count.
- **`LIKE '%abc'`** (leading wildcard) can't use a B+tree index. `LIKE 'abc%'` can.

:::pitfall[`LIMIT` without `ORDER BY` has no guaranteed order]{level=junior}
**`LIMIT` without `ORDER BY`** gives an undefined order. It looks right today; tomorrow the plan changes and your pages shift. Always `ORDER BY` a unique key (e.g. append `id`) when paginating.
:::

## 5. Modelling: the ERD

An **ERD** (Entity-Relationship Diagram) shows the entities in a system and how they relate. It's the design step *before* you write `CREATE TABLE`. It has three building blocks:

- **Entity:** a thing you need to store: Student, Course, Teacher...
- **Attribute:** a property of an entity: id, name, date of birth...
- **Relationship:** how entities connect: 1-1, 1-n, n-n.

The slide scenario is an online course platform where learners sign up for courses. Candidate entities: **Teacher, Student, Course, Chapter, Lesson, Admin**. I draw the full model in the exercises below.

### 5.1. Three kinds of relationship

| Relationship | Example | How to implement |
| --- | --- | --- |
| **1-1** | A student has exactly one student card | FK on one side **plus `UNIQUE`** |
| **1-n** | A course has many chapters | FK on the **many** side (`chapter.course_id`) |
| **n-n** | Students take many subjects; subjects have many students | A **junction table** with two FKs |

```mermaid
erDiagram
  STUDENT ||--|| STUDENT_CARD : "has"
  COURSE  ||--o{ CHAPTER      : "contains"
  STUDENT ||--o{ STUDENT_SUBJECT : "enrolls"
  SUBJECT ||--o{ STUDENT_SUBJECT : "is taken in"
```

### 5.2. Relational databases, primary keys and foreign keys

- **Relational database:** data is organized into many tables; each table represents an entity; tables are linked by keys.
- **Primary key (PK):** uniquely identifies each row in a table.
- **Foreign key (FK):** a column in one table that points to the PK (or a UNIQUE column) of another table. It's the "common ground" that links two tables. The DBMS refuses an FK value that points to a non-existent row (**referential integrity**).

```sql
CREATE TABLE student (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

-- 1-1: the UNIQUE on student_id is what turns 1-n into 1-1
CREATE TABLE student_card (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT NOT NULL UNIQUE,
  issued_on  DATE   NOT NULL,
  CONSTRAINT fk_card_student FOREIGN KEY (student_id) REFERENCES student(id)
);

-- 1-n: FK on the "many" side
CREATE TABLE book (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(200) NOT NULL,
  borrower_id BIGINT NULL,
  CONSTRAINT fk_book_student FOREIGN KEY (borrower_id) REFERENCES student(id)
);

-- n-n: junction table with a composite PK to prevent duplicate enrolments
CREATE TABLE subject (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE student_subject (
  student_id  BIGINT   NOT NULL,
  subject_id  BIGINT   NOT NULL,
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, subject_id),
  KEY idx_ss_subject (subject_id),
  CONSTRAINT fk_ss_student FOREIGN KEY (student_id) REFERENCES student(id),
  CONSTRAINT fk_ss_subject FOREIGN KEY (subject_id) REFERENCES subject(id)
);
```

**Where the slides fall short, and what to fix when you do it yourself:**

:::pitfall[A 1-1 relationship needs `UNIQUE` on the foreign key, or it is really 1-n]{level=junior}
Implementing a 1-1 relationship (student ↔ student card) by just adding `student_id` as an FK on the card table **without `UNIQUE`** lets a student have many cards, so it's really 1-n. Technically the FK can go on either side, but put it on the *dependent* table (a card can't exist without a student) and always add `UNIQUE`.
:::

2. The slides' junction table uses an auto-increment `ID` as PK but **no `UNIQUE(student_id, subject_id)`**, so a student can enrol in the same subject twice. Use a composite PK as above, or keep the surrogate id and add a unique constraint.
3. Some slide DDL has typos (`create table chaper`, a trailing comma before `)`, a Course table with a `SUBJECT_ID` column, a Chapter table with `BOOK_ID`). Run it as-is and you'll get syntax errors.
4. Column order in a composite PK matters: `(student_id, subject_id)` is great for "subjects of student X". For the reverse lookup "students of subject Y" you need an extra index on `(subject_id)`, which is `idx_ss_subject` above. MySQL creates an index for an FK automatically if none exists; **PostgreSQL doesn't**, so you have to create it yourself.

### 5.3. `ON DELETE` and `ON UPDATE`

The slides don't mention it, but interviewers like to ask: what happens to child rows when a parent row is deleted?

| Option | Behaviour |
| --- | --- |
| `RESTRICT` / `NO ACTION` (default) | Block deleting the parent while children exist |
| `CASCADE` | Delete the children too |
| `SET NULL` | Set the children's FK to NULL |

:::tradeoff[`ON DELETE CASCADE` vs `RESTRICT` on a foreign key]{level=mid}
When a parent row is deleted: `RESTRICT`/`NO ACTION` (default) blocks the delete while children exist, `CASCADE` deletes the children too, `SET NULL` sets the children's FK to NULL.

`CASCADE` is handy but dangerous: one `DELETE` can silently remove thousands of rows across three other tables. For important business data (orders, payments) I usually keep `RESTRICT` and handle deletion deliberately in code, or use soft delete ([part 3](/en/posts/database-phan-3)).
:::

## 6. JOINs: reading from several tables

When the information you need is spread across related tables, you use `JOIN`.

```mermaid
flowchart LR
  subgraph INNER["INNER JOIN"]
    i1["Only rows that match in both tables"]
  end
  subgraph LEFT["LEFT JOIN"]
    l1["Every row of the left table + matching right rows (NULL if none)"]
  end
  subgraph RIGHT["RIGHT JOIN"]
    r1["Every row of the right table + matching left rows (NULL if none)"]
  end
```

```sql
-- INNER JOIN: students and the books they've borrowed (only those who borrowed)
SELECT s.name, b.title
FROM student s
INNER JOIN book b ON b.borrower_id = s.id;

-- LEFT JOIN: every student; title is NULL for those who borrowed nothing
SELECT s.name, b.title
FROM student s
LEFT JOIN book b ON b.borrower_id = s.id;

-- Every book; name is NULL for books nobody has borrowed.
-- You could write a RIGHT JOIN, but swapping the tables and using LEFT JOIN reads better.
SELECT b.title, s.name
FROM book b
LEFT JOIN student s ON s.id = b.borrower_id;
```

Results with sample data (An borrowed 2 books, Binh and Chi borrowed none, SICP is on the shelf):

| Query | Result |
| --- | --- |
| INNER | (An, Clean Code), (An, DDIA) |
| LEFT from student | (An, Clean Code), (An, DDIA), (Binh, NULL), (Chi, NULL) |
| LEFT from book | (Clean Code, An), (DDIA, An), (SICP, NULL) |

The slides define RIGHT JOIN as "returns rows from the left table and matching rows from the right". That's wrong: a RIGHT JOIN keeps **every row of the right table**. The slide's example code is correct, though.

Common stumbling points:

:::pitfall[A right-table condition in `WHERE` turns a LEFT JOIN into an INNER JOIN]{level=mid}
**With a LEFT JOIN, a condition in `ON` is not the same as one in `WHERE`.** `LEFT JOIN book b ON b.borrower_id = s.id AND b.year > 2020` keeps every student. `... WHERE b.year > 2020` drops students with no books (because `NULL > 2020` is UNKNOWN), silently turning the LEFT JOIN into an INNER JOIN.
:::

- **`FULL OUTER JOIN`:** PostgreSQL has it, MySQL doesn't. In MySQL, emulate it with `LEFT JOIN ... UNION ... RIGHT JOIN`.
- **`CROSS JOIN`** (Cartesian product): N × M rows. Forget the join condition and that's what you get.
- **Self join:** a table joined to itself, e.g. `employee e JOIN employee m ON e.manager_id = m.id`.

:::pitfall[Joining two one-to-many relations at once multiplies aggregates (fan-out)]{level=mid}
**Join fan-out:** joining one customer to 5 orders and 3 addresses gives 15 rows, and `SUM(order.total)` is now tripled. Fix it by aggregating in a subquery first and joining afterwards.
:::

How the DBMS actually executes a join: MySQL mostly uses **nested loop joins** (with an index on the join column, each iteration is one B+tree lookup) and since 8.0.18 also has a **hash join** for non-indexed joins. PostgreSQL also has **merge joins**. This is why FK columns almost always need an index.

## 7. GROUP BY and HAVING

**`GROUP BY`** collapses rows that share values in one or more columns into groups, then computes aggregates per group: `COUNT`, `SUM`, `AVG`, `MAX`, `MIN`.

**`HAVING`** filters **groups** based on aggregate results. `WHERE` filters **rows** before grouping.

```sql
-- Count books per publishing city
SELECT publisher_city, COUNT(*) AS book_count
FROM book
GROUP BY publisher_city;

-- Subjects where every exam score is above 7, with the number of attempts
SELECT subject_name, COUNT(*) AS attempts
FROM exam_result
GROUP BY subject_name
HAVING MIN(score) > 7;

-- WHERE and HAVING together: only paid orders,
-- then only customers who spent more than 10M
SELECT customer_id, SUM(total) AS spent
FROM orders
WHERE status = 'PAID'
GROUP BY customer_id
HAVING SUM(total) > 10000000;
```

A handy trick: `HAVING MIN(score) > 7` means "**every** row in the group satisfies it", while `HAVING MAX(score) > 7` means "**at least one** row does".

**The golden rule of GROUP BY:** every column in `SELECT` must be in `GROUP BY`, or inside an aggregate, or **functionally dependent** on a grouped column (grouping by `teacher.id`, the PK, lets you select `teacher.name`). MySQL 8 enables `ONLY_FULL_GROUP_BY` by default to enforce this. MySQL 5.6 and earlier let you select any column and returned an arbitrary value from the group, a classic source of bugs. PostgreSQL also accepts the PK-dependency case.

## 8. The logical execution order of SELECT

We *write* `SELECT ... FROM ... WHERE ...`, but the DBMS *logically processes* it in a different order:

```mermaid
flowchart LR
  A["1. FROM + JOIN"] --> B["2. WHERE"] --> C["3. GROUP BY"] --> D["4. HAVING"] --> E["5. SELECT<br/>(expressions, aliases, window functions)"] --> F["6. DISTINCT"] --> G["7. ORDER BY"] --> H["8. LIMIT / OFFSET"]
```

What this means in practice:

- `WHERE` **can't** use an alias defined in `SELECT` or an aggregate, because SELECT hasn't run and groups don't exist yet. Filter on aggregates with `HAVING`.
- `ORDER BY` can use aliases because it runs after `SELECT`.
- `LIMIT` runs last: `LIMIT 10` doesn't make the grouping/sorting cheaper unless an index lets the engine stop early.
- Dialect differences: MySQL is lenient and allows aliases in `GROUP BY` and `HAVING`. PostgreSQL allows them in `GROUP BY`/`ORDER BY` but **not** in `HAVING`/`WHERE`. Writing standard SQL (repeat the expression in `HAVING`) keeps your code portable.

This is the **logical** order. The optimizer is free to change the **physical** order (push predicates down early, use an index to skip sorting) as long as the result is the same.

## Exercises

These restate the course exercises in my own words. All solutions are mine and were run on MySQL 8.4.

### Exercise 1: Student scores table

**Task:** create a students table with an id (integer PK), name, date of birth, maths score and English score (decimals). Then: (a) get the name and maths score of everyone scoring above 8 in maths; (b) compute the average maths score; (c) set student 1's English score to 9.5; (d) delete students with a maths score below 5; (e) sort by English score, highest first.

```sql
CREATE TABLE students (
  student_id    INT PRIMARY KEY,
  student_name  VARCHAR(100) NOT NULL,
  date_of_birth DATE,
  math_score    DECIMAL(4,2) CHECK (math_score BETWEEN 0 AND 10),
  english_score DECIMAL(4,2) CHECK (english_score BETWEEN 0 AND 10)
);

INSERT INTO students VALUES
  (1, 'An',   '2003-04-12', 8.50, 7.00),
  (2, 'Binh', '2002-11-03', 4.50, 6.50),
  (3, 'Chi',  '2003-01-25', 9.25, 8.75),
  (4, 'Dung', '2004-07-30', NULL, 9.00);

-- (a)
SELECT student_name, math_score FROM students WHERE math_score > 8.0;
-- (b)
SELECT ROUND(AVG(math_score), 2) AS avg_math FROM students;
-- (c)
UPDATE students SET english_score = 9.5 WHERE student_id = 1;
-- (d)
DELETE FROM students WHERE math_score < 5.0;
-- (e)
SELECT * FROM students ORDER BY english_score DESC, student_id;
```

Notes:

- `DECIMAL(4,2)` covers 0.00–10.00 with no `FLOAT` rounding error, and the `CHECK` rejects nonsense scores.
- (b) returns `7.42`, which is (8.5 + 4.5 + 9.25) / **3**. `AVG` skips Dung because Dung's score is NULL. If the business wants "no score" to count as 0, write `AVG(COALESCE(math_score, 0))`. A favourite interview question.
- (d) does **not** delete Dung, because `NULL < 5` is UNKNOWN. Whether that's the intended behaviour is a question for whoever wrote the requirement.
- (e) adds `student_id` as a tie-breaker so the order is always deterministic when two scores are equal.

### Exercise 2: ERD for an online course platform

**Task:** design the database for an online course platform: learners enrol in courses and leave ratings and reviews; the platform manages teachers and courses. Go through four steps: identify entities, add attributes, define relationships, create the tables.

**Step 1, entities:** Teacher, Learner, Course, Chapter, Lesson, Admin. Plus two entities that "come out of" relationships: Enrollment (a learner in a course, with rating/review) and LessonProgress (progress per lesson).

**Steps 2 and 3, attributes and relationships:**

```mermaid
erDiagram
  TEACHER ||--o{ COURSE : teaches
  COURSE  ||--o{ CHAPTER : has
  CHAPTER ||--o{ LESSON : has
  LEARNER ||--o{ ENROLLMENT : makes
  COURSE  ||--o{ ENROLLMENT : receives
  LEARNER ||--o{ LESSON_PROGRESS : tracks
  LESSON  ||--o{ LESSON_PROGRESS : "is tracked in"
  TEACHER {
    int id PK
    string name
  }
  COURSE {
    int id PK
    string title
    int teacher_id FK
  }
  CHAPTER {
    int id PK
    int course_id FK
    string title
    int position
  }
  LESSON {
    int id PK
    int chapter_id FK
    string title
    int position
  }
  LEARNER {
    int id PK
    string name
    string status
  }
  ENROLLMENT {
    int learner_id PK
    int course_id PK
    int rating
    datetime enrolled_at
  }
  LESSON_PROGRESS {
    int learner_id PK
    int lesson_id PK
    string status
    datetime updated_at
  }
```

Admin is a management role with no data relationship to courses, so I left it off the diagram. Real systems usually merge Admin/Teacher/Learner into one `user` table plus a `role` table.

**Step 4, the tables:**

```sql
CREATE TABLE teacher (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

CREATE TABLE learner (
  id     INT AUTO_INCREMENT PRIMARY KEY,
  name   VARCHAR(100) NOT NULL,
  status VARCHAR(10)  NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE course (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(200) NOT NULL,
  teacher_id INT NULL,                         -- a course may not be assigned yet
  FOREIGN KEY (teacher_id) REFERENCES teacher(id)
);

CREATE TABLE enrollment (
  learner_id  INT      NOT NULL,
  course_id   INT      NOT NULL,
  rating      TINYINT  NULL CHECK (rating BETWEEN 1 AND 5),
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, course_id),
  KEY idx_enroll_course (course_id),
  FOREIGN KEY (learner_id) REFERENCES learner(id),
  FOREIGN KEY (course_id)  REFERENCES course(id)
);

CREATE TABLE chapter (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  title     VARCHAR(200) NOT NULL,
  position  INT NOT NULL,
  FOREIGN KEY (course_id) REFERENCES course(id)
);

CREATE TABLE lesson (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  chapter_id INT NOT NULL,
  title      VARCHAR(200) NOT NULL,
  position   INT NOT NULL,
  FOREIGN KEY (chapter_id) REFERENCES chapter(id)
);

CREATE TABLE lesson_progress (
  learner_id INT NOT NULL,
  lesson_id  INT NOT NULL,
  status     ENUM('IN_PROGRESS', 'COMPLETED') NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, lesson_id),
  KEY idx_progress_lesson (lesson_id),
  FOREIGN KEY (learner_id) REFERENCES learner(id),
  FOREIGN KEY (lesson_id)  REFERENCES lesson(id)
);
```

Design decisions worth pointing out:

- "Not started" is **not stored as a row**. No row in `lesson_progress` means the learner hasn't started. That way enrolling in a course doesn't insert thousands of rows.
- A `position` column orders chapters and lessons. Don't rely on `id`, because teachers will want to reorder them.
- The slides list two sample queries for this step. "Names of active learners": `SELECT name FROM learner WHERE status = 'ACTIVE';`. "Courses of learner 1": `SELECT c.* FROM enrollment e JOIN course c ON c.id = e.course_id WHERE e.learner_id = 1;`.

### Exercise 3: Three queries on the student/card/subject model

Using `student`, `student_card`, `subject` and `student_subject` from section 5.2.

**(a) Each student's details and how many subjects they've taken.**

```sql
SELECT s.id, s.name, COUNT(ss.subject_id) AS subject_count
FROM student s
LEFT JOIN student_subject ss ON ss.student_id = s.id
GROUP BY s.id, s.name;
```

You need the `LEFT JOIN` and `COUNT(ss.subject_id)` (not `COUNT(*)`), so students with no subjects show up with 0. `COUNT(*)` would count the NULL row produced by the LEFT JOIN and return 1, which is wrong.

**(b) Each student with their card details.**

```sql
SELECT s.id, s.name, c.id AS card_id, c.issued_on
FROM student s
LEFT JOIN student_card c ON c.student_id = s.id;
```

Thanks to `UNIQUE(student_id)`, each student produces at most one row. Use an `INNER JOIN` if you only want students who already have a card.

**(c) Each subject with the number of students who took it.**

```sql
SELECT sub.id, sub.name, COUNT(ss.student_id) AS student_count
FROM subject sub
LEFT JOIN student_subject ss ON ss.subject_id = sub.id
GROUP BY sub.id, sub.name
ORDER BY student_count DESC;
```

The `idx_ss_subject (subject_id)` index stops this from scanning the whole junction table.

### Exercise 4: Nine GROUP BY/HAVING drills on the course platform

Using the schema from Exercise 2. Sample data: 4 teachers (Quang teaches nothing), 6 courses (Kafka has no teacher yet), 3 learners.

**4.1. Number of courses assigned to each teacher.**

```sql
SELECT teacher_id, COUNT(*) AS course_count
FROM course
WHERE teacher_id IS NOT NULL
GROUP BY teacher_id;
```

Without `WHERE teacher_id IS NOT NULL` you get a `NULL` group holding the unassigned courses.

**4.2. Same, with the teacher's id and name; only teachers with at least one course.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name;
```

The `INNER JOIN` already drops teachers with no courses, so "≥ 1" holds automatically. If the threshold were 2, add `HAVING COUNT(c.id) >= 2`.

**4.3. Same as 4.2 but paginated, at most 2 rows per page, return page 2.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name
ORDER BY t.id
LIMIT 2 OFFSET 2;            -- OFFSET = (page - 1) * size
```

The slide's solution has no `ORDER BY`, so "page 2" isn't guaranteed to be stable between calls. On large tables OFFSET also gets slower with every page. The alternative (keyset pagination) is in [part 3](/en/posts/database-phan-3).

**4.4. Same as 4.2 but including teachers with no courses.**

```sql
SELECT t.id, t.name, COUNT(c.id) AS course_count
FROM teacher t
LEFT JOIN course c ON c.teacher_id = t.id
GROUP BY t.id, t.name;
```

Quang shows up with `course_count = 0`. The key is driving from `teacher` and using a `LEFT JOIN`.

**4.5. Every learner with all the courses they've enrolled in.**

```sql
SELECT l.id, l.name, c.title
FROM learner l
JOIN enrollment e ON e.learner_id = l.id
JOIN course c     ON c.id = e.course_id
ORDER BY l.id, c.id;
```

**4.6. Average rating per course, only courses averaging ≥ 4.0.**

```sql
SELECT c.id, c.title,
       ROUND(AVG(e.rating), 2) AS avg_rating,
       COUNT(e.rating)         AS rating_count
FROM course c
JOIN enrollment e ON e.course_id = c.id
GROUP BY c.id, c.title
HAVING AVG(e.rating) >= 4.0;
```

I added `rating_count`: a 5.0 average from one rating is less trustworthy than 4.6 from 2,000. Real systems usually need a minimum (`HAVING COUNT(e.rating) >= 10`) or a weighted (Bayesian) average. The slide's solution is missing the `S` in `SELECT`.

**4.7. Learners, their courses, and each course's teacher.**

```sql
SELECT l.name AS learner, c.title AS course, t.name AS teacher
FROM learner l
JOIN enrollment e ON e.learner_id = l.id
JOIN course c     ON c.id = e.course_id
LEFT JOIN teacher t ON t.id = c.teacher_id
ORDER BY l.id, c.id;
```

`LEFT JOIN teacher` so a course without a teacher doesn't make the enrolment disappear.

**4.8. Learners, their courses, the chapters/lessons of those courses, and each learner's status per lesson.**

```sql
SELECT l.name  AS learner,
       c.title AS course,
       ch.title AS chapter,
       ls.title AS lesson,
       COALESCE(p.status, 'NOT_STARTED') AS status
FROM enrollment e
JOIN learner l  ON l.id = e.learner_id
JOIN course c   ON c.id = e.course_id
JOIN chapter ch ON ch.course_id = c.id
JOIN lesson ls  ON ls.chapter_id = ch.id
LEFT JOIN lesson_progress p
       ON p.lesson_id = ls.id
      AND p.learner_id = e.learner_id
ORDER BY l.id, c.id, ch.position, ls.position;
```

The slide's solution has two instructive problems. (1) After the `LEFT JOIN` to the progress table, it `INNER JOIN`s the student table on a column from the progress table, which drops every "not started" lesson (NULL column), so the LEFT JOIN achieves nothing. (2) It has a `GROUP BY` with no aggregates, which is just a disguised `DISTINCT`. The right approach: start from `enrollment` (who takes which course) to produce every (learner, lesson) pair, then LEFT JOIN progress with **both** `lesson_id` and `learner_id` in the `ON` clause.

**4.9. For each lesson: course/chapter/lesson info plus how many learners completed it, are in progress, and haven't started.** (No solution on the slides.)

```sql
SELECT c.title  AS course,
       ch.title AS chapter,
       ls.title AS lesson,
       COUNT(e.learner_id)                                AS enrolled,
       COUNT(CASE WHEN p.status = 'COMPLETED'   THEN 1 END) AS completed,
       COUNT(CASE WHEN p.status = 'IN_PROGRESS' THEN 1 END) AS in_progress,
       COUNT(e.learner_id) - COUNT(p.learner_id)          AS not_started
FROM course c
JOIN chapter ch ON ch.course_id = c.id
JOIN lesson ls  ON ls.chapter_id = ch.id
LEFT JOIN enrollment e      ON e.course_id = c.id
LEFT JOIN lesson_progress p ON p.lesson_id = ls.id AND p.learner_id = e.learner_id
GROUP BY c.id, c.title, ch.id, ch.title, ch.position, ls.id, ls.title, ls.position
ORDER BY c.id, ch.position, ls.position;
```

The technique is **conditional aggregation**: `COUNT(CASE WHEN ... THEN 1 END)` counts conditionally in a single pass instead of three subqueries. "Not started" is enrolled learners minus learners with a progress row. Sample output:

| course | chapter | lesson | enrolled | completed | in_progress | not_started |
| --- | --- | --- | --- | --- | --- | --- |
| Java Core | Basics | Variables | 2 | 2 | 0 | 0 |
| Java Core | Basics | Loops | 2 | 0 | 1 | 1 |
| Java Core | OOP | Classes | 2 | 0 | 0 | 2 |
| SQL | Select | WHERE | 2 | 1 | 0 | 1 |

MySQL lets you write the shorter `SUM(p.status = 'COMPLETED')`, but that returns `NULL` (not 0) when every row is NULL, and it doesn't run on PostgreSQL (which has its own `COUNT(*) FILTER (WHERE ...)`). The `COUNT(CASE ...)` form works on both.

## Interview questions

### Junior

:::interview[How is a primary key different from a unique key?]{level=junior}
Both prevent duplicates. A PK can't be NULL and there's only one per table. You can have many unique keys per table and (in MySQL/Postgres) they allow multiple NULLs. In InnoDB the PK is also the clustered index that determines how rows are laid out on disk.
:::

:::interview[What's the difference between WHERE and HAVING?]{level=junior}
`WHERE` filters individual rows before grouping and can't use aggregates. `HAVING` filters groups after `GROUP BY` and can use `COUNT`, `SUM` and so on. Anything you can filter in `WHERE` should go there, because it shrinks the data before grouping.
:::

:::interview[INNER JOIN vs LEFT JOIN?]{level=junior}
INNER keeps only rows that match on both sides. LEFT keeps every row from the left table and fills the right-hand columns with NULL when there's no match. "List every customer with their order count, including customers who never bought anything" needs a LEFT JOIN with `COUNT(o.id)`.
:::

:::interview[DELETE vs TRUNCATE vs DROP?]{level=junior}
`DELETE` removes rows matching a condition, logs each one, can be rolled back and fires triggers. `TRUNCATE` removes all rows very quickly and resets auto-increment; in MySQL it's DDL, so no rollback. `DROP` removes the table and its structure.
:::

:::interview[How do you implement a many-to-many relationship?]{level=junior}
With a junction table holding two FKs to the two tables, a composite PK (or UNIQUE) on the pair to prevent duplicates, and an index on the second FK for reverse lookups. The junction table often carries attributes of the relationship itself, like an enrolment date or a rating.
:::

### Mid

:::interview[Why do `COUNT(*)` and `COUNT(column)` differ after a LEFT JOIN?]{level=mid}
`COUNT(*)` counts every row, including the NULL-filled rows the LEFT JOIN produces. `COUNT(col)` skips NULLs. Counting "orders per customer" with `COUNT(*)` returns 1 for customers with no orders. Count a column from the right-hand table, usually its PK.
:::

:::interview[What's the logical execution order of SELECT, and why can't you use an alias in WHERE?]{level=mid}
FROM/JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT. Aliases are created in the SELECT step, after WHERE, so WHERE can't see them. ORDER BY runs later, so it can. MySQL leniently allows aliases in HAVING; PostgreSQL doesn't.
:::

:::interview[What's the trap with `NOT IN`?]{level=mid}
If the subquery returns even one NULL, `x NOT IN (...)` becomes UNKNOWN for every x and the result is empty. Use `NOT EXISTS` or `LEFT JOIN ... WHERE right.id IS NULL` (an anti-join) instead.
:::

:::interview[What happens if you LEFT JOIN and then filter the right table in WHERE?]{level=mid}
Unmatched rows have NULLs in the right-hand columns. A condition like `WHERE r.status = 'X'` evaluates to UNKNOWN for them and drops them, so the result is identical to an INNER JOIN. To keep the left rows, move the condition into `ON`.
:::

:::interview[When would you use `ON DELETE CASCADE`?]{level=mid}
When the child rows are an inseparable part of the parent with no business value of their own, e.g. the lines of a temporary shopping cart. Avoid it for financial, historical or audit data: one delete can spread much further than intended. Prefer `RESTRICT` and deliberate deletion or archiving.
:::

### Senior

:::interview[Choosing a primary key: auto-increment, UUID v4 or UUID v7/ULID?]{level=senior}
Auto-increment: small and increasing, ideal for a clustered index; but it leaks record counts, can't be generated client-side, and makes merging shards awkward. UUID v4: can be generated anywhere, but it's random, so inserts scatter across the B+tree, causing page splits and poor buffer pool usage, and its 16 bytes are repeated in every secondary index. UUID v7/ULID have a time prefix, so they stay roughly increasing while remaining globally unique. Store them as `BINARY(16)` (MySQL) or `uuid` (Postgres), never `VARCHAR(36)`.
:::

:::interview[A JOIN fans out and SUM comes out wrong. How do you fix it?]{level=senior}
Joining a parent to two 1-n child tables at once multiplies the rows, so totals get multiplied too. Aggregate each child table per parent key in a subquery/CTE first, then join those one-row-per-parent results. A correlated subquery in SELECT also works. Sanity-check by comparing `COUNT(*)` before and after the join.
:::

:::interview[How does a database execute a JOIN, and why do FK columns need an index?]{level=senior}
Nested loop join: for each row of the outer table, look up the inner table. With an index each lookup is O(log n); without one it's a full scan, so O(n × m) overall. MySQL 8.0.18+ adds hash joins for the no-index case; PostgreSQL also has merge joins. An index on the FK also speeds up deleting or updating parent rows, because the database has to check the child table. Postgres doesn't create FK indexes automatically, which is a common performance bug.
:::

:::interview[What types do you use for money and for time?]{level=senior}
Money: `DECIMAL` (or an integer in the smallest unit, like cents), never FLOAT/DOUBLE because of binary rounding. Time: store UTC. In MySQL, `DATETIME` has no time zone (the application must guarantee UTC), while `TIMESTAMP` converts but stops at 2038. In Postgres, use `timestamptz`. On the Java side map to `Instant`/`OffsetDateTime`, not `LocalDateTime`, for absolute points in time.
:::

## Useful phrases for interviews

- "I'd start by identifying the core entities and their relationships, then turn that ERD into tables."
- "This is a one-to-many relationship, so the foreign key goes on the 'many' side."
- "For a many-to-many relationship I'd add a junction table with a composite primary key on both foreign keys."
- "I'd enforce that rule in the database with a unique constraint, not just in application code."
- "Since we need customers with zero orders as well, this has to be a LEFT JOIN, and I'd count the order id rather than star."
- "WHERE filters rows before grouping; HAVING filters the groups afterwards."
- "Logically the query runs FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, and LIMIT last."
- "Without an ORDER BY, the result order isn't guaranteed, so pagination wouldn't be deterministic."
- "I keep money in DECIMAL and timestamps in UTC to avoid rounding and time-zone bugs."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
