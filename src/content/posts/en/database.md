---
title: "Databases: tables, data types, primary keys and basic SQL"
description: "Why a database beats plain files, what a DBMS does, tables, data types, primary keys, the SQL command groups, NULL, and how to change a schema safely once a table is big."
date: 2026-11-17
area: database
level: junior
kind: concept
series: backend-fundamentals
tags: [primary-key, data-types, null-handling, ddl, schema-migration, utf8mb4]
---

> **Databases** series: **1. Tables and basic SQL** · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

The first post in the Databases series: a single table, from data types and primary keys to basic SQL and the NULL trap, ending with schema changes on a hundred-million-row table. Examples use **MySQL 8** (InnoDB), with notes where PostgreSQL differs; the next post ([ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by)) connects several tables.

:::summary
- Files have no transactions, constraints or concurrency control; a DBMS handles all of that.
- Money in `DECIMAL`, big-table ids in `BIGINT` from day one, strings in `utf8mb4`.
- InnoDB: the primary key is the clustered index, so keep it short and increasing (avoid UUID v4).
- NULL means "unknown": `= NULL` is never true, `NOT IN` with a NULL returns nothing.
- `AVG`/`COUNT(col)` skip NULLs; `LIMIT` without `ORDER BY` shifts pages.
- `ALTER TABLE` runs INSTANT, INPLACE or COPY; always state the `ALGORITHM`.
- An "online" `ALTER` still freezes the table if a long transaction holds a metadata lock.

**Picture it:** a database is a warehouse with a storekeeper: everyone goes through one ledger, with rules and a lock on the door, instead of each person scribbling on their own sheet of paper.
:::

**At a glance:**

```mermaid
flowchart TD
  F[File] -->|"no transactions, constraints, concurrency"| DB[DBMS]
  DB --> TY[Pick types]
  TY --> T1["Money: DECIMAL"]
  TY --> T2["Id: BIGINT"]
  TY --> T3["Strings: utf8mb4"]
  DB --> PK["Clustered PK: short, increasing"]
  DB --> N["NULL = unknown"]
  DB --> AL["ALTER: INSTANT / INPLACE / COPY"]
  AL -.->|trap| ML["Long transaction holds metadata lock"]
```

::::sheet
### Why not store data in files
Files are quick at first but bring duplication, inconsistency and broken concurrent writes. Above all, files **have no transactions**; a DBMS (like MySQL) handles that.

- Duplication: customer address copied into many files
- Inconsistency: fix one file, forget the other
- Concurrent writes: one person's line overwrites another's
- Crash mid-write: half new data, half old

### Choosing column types
A wrong type chosen early is very expensive to fix later. Three rules: money is **`DECIMAL`**, big-table ids are **`BIGINT`**, strings are **`utf8mb4`**.

| Data | Type | Why |
| --- | --- | --- |
| Money | `DECIMAL(12,2)` | `FLOAT`: 0.1 + 0.2 ≠ 0.3 |
| Id | `BIGINT` | `INT` runs out at 2.1 billion |
| Strings | `VARCHAR` + `utf8mb4` | MySQL's `utf8` can't store emoji |
| Timestamps | Store in UTC | `TIMESTAMP` ends in 2038 |

### Primary keys in InnoDB
A primary key points at exactly one row. In InnoDB it is the **clustered index**: the whole row lives in a B+tree sorted by PK, so the PK should be **short and increasing**.

```sql
CREATE TABLE person (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  cccd VARCHAR(12) UNIQUE   -- natural key
);
-- random UUID v4: page splits, fragmentation
-- need a UUID: v7 or ULID, BINARY(16)
```

### NULL means "unknown"
SQL uses **three-valued** logic (TRUE, FALSE, UNKNOWN), and `WHERE` keeps only TRUE rows. NULL isn't 0 or an empty string.

| Expression | Result |
| --- | --- |
| `col = NULL` | Never true, use `IS NULL` |
| `NOT IN` meets one NULL | Empty, use `NOT EXISTS` |
| `COUNT(col)`, `AVG(col)` | Skip NULL rows |

### ALTER on a big table
An `ALTER` that takes milliseconds on a small table can block writes for hours on 100 million rows. State the **`ALGORITHM`** so MySQL errors out instead of silently falling back to COPY.

```mermaid
flowchart TD
  A["ALTER TABLE"] --> B{"Which change?"}
  B -->|"add column, change DEFAULT"| C["INSTANT: metadata only"]
  B -->|"add index"| D["INPLACE: writes usually allowed"]
  B -->|"change type, charset"| E["COPY: copies table, blocks writes"]
```

### Remember
- MySQL is the DBMS, `shop_db` a database on it.
- MySQL DDL auto-commits; PostgreSQL can roll DDL back.
- Renaming a column during rolling deploys: expand/contract in steps.
- Manage migrations with Flyway or Liquibase.
### Interview points
- Why not a UUID v4 primary key? → Random inserts cause page splits, bloated indexes.
- What does `NOT IN` with a NULL return? → Nothing, since `id <> NULL` is UNKNOWN.
- `DELETE` vs `TRUNCATE` vs `DROP`? → Deletes rows, empties fast, drops the table.
### Common mistakes
- An "online" `ALTER` still hangs the table: a long transaction holds the metadata lock.
- `UPDATE`/`DELETE` without `WHERE` hits the whole table.
- `LIMIT` without `ORDER BY`: undefined order, shifting pages.
::::

## 1. Why plain files are not enough

**Key idea:** above all, files have no transactions: crash halfway through writing two files and you're left with half new, half old data.

| Problem | Example |
| --- | --- |
| **Data redundancy** | Customer address copied into many files |
| **Data inconsistency** | Fix one file, forget the other |
| **Difficult data access** | Every question means writing filtering code |
| **Weak security** | Permissions only per file |
| **Difficult concurrent access** | Two processes overwrite each other |

A database gives you ACID ([transactions post](/en/posts/transaction-isolation-locking)) so that can't happen.

::::deep[Concrete examples for each file problem]
- Redundancy: the customer's address is copied into the orders, invoices and shipping files; update one and they disagree.
- Access: "Every order over 1M in March" means writing code to read and filter every line.
- Security: you can't "show the name but hide the salary".
- Concurrency: two processes write the same file and one overwrites the other's lines.
::::

## 2. Data, database, DBMS

**Key idea:** *MySQL is a DBMS; `shop_db` is a database running on it*; in an interview, be precise.

Data is raw information; a database is data organized in a model; a DBMS is the software that manages it.

::::deep[What a DBMS does]
- Models: tables, JSON documents, key-value pairs, graphs... MySQL uses tables, MongoDB uses JSON/BSON documents.
- A DBMS (Database Management System) defines the model, provides a query language (SQL for relational systems), and handles permissions, concurrency, backup/recovery, and logging so it survives crashes.
- Examples: MySQL, PostgreSQL, SQL Server, Oracle (relational); MongoDB (document); Redis (key-value).
- People say "database" when they mean the DBMS.
::::

### A short history

The date to remember: 1970, when Ted Codd at IBM published the relational model, the foundation of SQL.

::::deep[Timeline from clay tablets to NoSQL]
| Year | Event |
| --- | --- |
| ~3000 BC | People recorded things like medical prescriptions on clay and stone tablets: the first "database" in the broadest sense. |
| 1938 | The first programmable computer. |
| 1961–1964 | The term *file system* appears. |
| 1970 | Edgar F. (Ted) Codd at IBM publishes the **relational model**; IBM builds SEQUEL, the ancestor of SQL. |
| 1979 | Oracle, the first commercial RDBMS. |
| 1995 | MySQL launches (named after "My", co-founder Monty Widenius's daughter). |
| 1998 | Carlo Strozzi coins "NoSQL" (originally for a relational database that didn't use SQL; the "non-relational" meaning caught on around 2009). |
::::

## 3. How data is stored

**Key idea:** each column has a fixed type and each row a primary key; pick the wrong type or key early and fixing it later is expensive.

### 3.1. Tables, rows, columns

A table looks like an Excel sheet, but the DBMS enforces column types and gives you constraints (NOT NULL, UNIQUE, CHECK, FOREIGN KEY), indexes and transactions.

::::deep[Table, column, row terminology]
- **Table**: a collection of related data. **Column**: an attribute with a name and a type. **Row** (record): one entry.
- Constraints are rules the DBMS checks for you. A relational database is, at heart, a set of tables linked to each other.
::::

### 3.2. Common data types (MySQL)

| Group | Types | Notes |
| --- | --- | --- |
| Integers | `TINYINT`, `INT`, `BIGINT` | Big-table ids: `BIGINT` from day one |
| Exact decimals | `DECIMAL(p, s)` | **Mandatory for money**; `DECIMAL(12,2)`: 12 digits, 2 after the point |
| Floating point | `FLOAT`, `DOUBLE` | 0.1 + 0.2 ≠ 0.3, never for money |
| Strings | `CHAR(n)`, `VARCHAR(n)`, `TEXT` | `CHAR` is fixed-length (country code `CHAR(2)`) |
| Date/time | `DATE`, `DATETIME`, `TIMESTAMP` | `TIMESTAMP` stored in UTC, stops at 2038; `DATETIME` has no time zone |
| Boolean | `BOOLEAN` | MySQL: an alias for `TINYINT(1)` |
| Semi-structured | `JSON` | Harder to constrain and index than normal columns |

JPA ([ORM and JPA](/en/posts/orm-va-jpa)): `BigDecimal` defaults to `DECIMAL(38,2)`, so always declare `precision`/`scale`; `String` defaults to `VARCHAR(255)`; enums are stored as strings ([Enums in the database and the API](/en/posts/enum-trong-database-va-api)).

:::pitfall[Two MySQL string traps]{level=mid}
`utf8` stores only 3 bytes per character, so emoji fail: always use `utf8mb4`. The collation `utf8mb4_0900_ai_ci` treats `e`, `E`, `ê` as equal: put `utf8mb4_bin` on token and hash columns.
:::

::::deep[Data types: MySQL and PostgreSQL details, string traps]
- Migrating `INT` to `BIGINT` on a 100M-row table is painful. `FLOAT`/`DOUBLE` have binary rounding errors. `VARCHAR` is variable-length. `TIMESTAMP` is converted to the session time zone. PostgreSQL has a real `boolean`.
- PostgreSQL differences worth knowing: `timestamptz`, `uuid`, `jsonb`, arrays, and `TEXT` is no slower than `VARCHAR`.
- `utf8` is an alias for `utf8mb3`, so no emoji or some rare CJK characters (which need 4 bytes). Strict mode fails the insert with `Incorrect string value`; without it the string is truncated. Use `utf8mb4` (the default since MySQL 8.0) for the database, tables, columns and the JDBC connection; changing a big table's charset later means copying the whole table.
- A collation is the rule set for comparing and sorting strings; `ai_ci` means accent-insensitive, case-insensitive. `WHERE name = 'le'` also matches `'Lê'`; `UNIQUE(email)` rejects `An@x.com` once `an@x.com` exists, which for email is usually what you want. Discount codes also need exact comparison; besides `utf8mb4_bin` there's `utf8mb4_0900_as_cs`. PostgreSQL is the other way round: case-sensitive by default, so use `citext` or a unique index on `lower(email)` for case-insensitive matching.
::::

::::deep[Hibernate 6 Java-to-SQL type mapping and the common "Data Types" table]
Hibernate 6's default mapping, plus the MySQL type you get when Hibernate generates the table:

| Java type | Standard SQL type | MySQL | Notes |
| --- | --- | --- | --- |
| `int` / `Integer` | `INTEGER` | `INT` | |
| `long` / `Long` | `BIGINT` | `BIGINT` | The sensible type for ids |
| `short` / `Short`, `byte` / `Byte` | `SMALLINT`, `TINYINT` | `SMALLINT`, `TINYINT` | |
| `float` / `Float`, `double` / `Double` | `FLOAT`, `DOUBLE PRECISION` | `FLOAT`, `DOUBLE` | Never for money |
| `BigDecimal` | `NUMERIC` / `DECIMAL` | `DECIMAL(38,2)` | Declare `@Column(precision = 12, scale = 2)` explicitly |
| `String` | `VARCHAR` | `VARCHAR(255)` | Change the length with `@Column(length = ...)` |
| `char` / `Character` | `CHAR(1)` | `CHAR(1)` | |
| `boolean` / `Boolean` | `BOOLEAN` | `BIT(1)` | In hand-written migrations `BOOLEAN` (= `TINYINT(1)`) reads fine too; PostgreSQL has a real `boolean` |
| `LocalDate`, `LocalTime` | `DATE`, `TIME` | `DATE`, `TIME` | |
| `LocalDateTime` | `TIMESTAMP` | `DATETIME(6)` | No time zone |
| `Instant`, `OffsetDateTime` | `TIMESTAMP WITH TIME ZONE` | `DATETIME(6)` or `TIMESTAMP(6)` | MySQL can't store the offset, so store UTC by convention; PostgreSQL uses `timestamptz` |
| `UUID` | (not in the standard) | `BINARY(16)` | PostgreSQL has a native `uuid` type |
| `enum` | | `TINYINT` (ORDINAL) or `VARCHAR`/`ENUM` (STRING) | Always use `@Enumerated(EnumType.STRING)` |
| `byte[]` | `VARBINARY` / `BLOB` | `VARBINARY(255)` | Put large files in object storage and keep only the path in the DB |

:::pitfall[The common "Data Types" table lists Hibernate types, not MySQL column types]{level=junior}
A widely shared table shows names like `integer`, `long`, `big_decimal`, `yes_no` and `true_false`, each with a Java type and an ANSI SQL type. That's **Hibernate 5's mapping-type table**, not MySQL column types: MySQL has no `yes_no` or `long` column.

`yes_no` and `true_false` were Hibernate 5's way of storing a `boolean` as `CHAR(1)` `'Y'/'N'` or `'T'/'F'`. Hibernate 6 dropped those names in favour of converters: `@Convert(converter = YesNoConverter.class)`, `TrueFalseConverter`, `NumericBooleanConverter` (package `org.hibernate.type`). Design tables in the DBMS's column types; the Java mapping is the ORM's job.
:::
::::

### 3.3. Primary key

A primary key is unique, never NULL, and points at exactly one row: two identical `("Trang", 25)` rows can still be told apart.

```sql
CREATE TABLE person (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  age  INT
);
```

| Choice | Do this |
| --- | --- |
| Natural vs surrogate key | Surrogate (generated id) as PK, `UNIQUE` on the natural key (national ID, email) |
| UUID | UUID v7 or ULID (time-ordered), stored as `BINARY(16)`; avoid UUID v4 |
| String PK `id VARCHAR(50)` | Avoid: every InnoDB secondary index stores a copy of the PK and bloats |

::::deep[Why UUID v4 and natural keys make bad PKs]
- A natural key has business meaning but tends to be "immutable until it isn't" (users change their email). A surrogate key has no meaning.
- **In InnoDB the primary key *is* the clustered index**: the whole row lives in the leaves of a B+tree ordered by the PK. A random UUID v4 makes inserts land anywhere in the tree, causing page splits and fragmentation. More in the [indexes post](/en/posts/database-phan-3).
::::

## 4. Talking to the data: SQL

**Key idea:** SQL is **declarative**: you say *what* you want, and the query optimizer decides *how* to get it (which index, which join order).

### 4.1. Command groups

| Group | Commands | Purpose |
| --- | --- | --- |
| DDL (Data Definition) | `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `RENAME` | Define structure |
| DML (Data Manipulation) | `INSERT`, `UPDATE`, `DELETE` | Change data |
| DQL (Data Query) | `SELECT` | Read data |
| DCL (Data Control) | `GRANT`, `REVOKE` | Permissions |
| TCL (Transaction Control) | `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` | Manage transactions |

**`RENAME`** is metadata-only and fast, but instantly breaks code using the old name: go through expand/contract (section 5.2).

MySQL DDL commits implicitly (you can't roll back an `ALTER TABLE`); PostgreSQL has transactional DDL.

::::deep[Command groups: the SQL standard, DQL and RENAME syntax]
- SQL's other strengths: it's **standardized** (ANSI/ISO SQL, learn once, use on many systems) and **readable**.
- Many sources put `SELECT` under **DML**; others give it its own group, **DQL**. What matters is that `SELECT` only reads.
- MySQL implicitly commits the open transaction on DDL (`CREATE`, `ALTER`, `DROP`...). PostgreSQL's transactional DDL is very handy for migrations.

```sql
RENAME TABLE student TO students;                      -- MySQL
ALTER TABLE students RENAME TO learners;               -- works in MySQL and PostgreSQL
ALTER TABLE learners RENAME COLUMN full_name TO name;  -- MySQL 8+, PostgreSQL
```
::::

### 4.2. Creating a table and CRUD

CRUD is `INSERT`, `SELECT`, `UPDATE`, `DELETE`; constraints let the database reject bad data itself.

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

| Command | What it does | Rollback? |
| --- | --- | --- |
| `DELETE` | Removes rows one by one, logged, fires triggers | Yes |
| `TRUNCATE` | Recreates the table, resets `AUTO_INCREMENT` | No (MySQL) |
| `DROP` | Removes the table itself | No |

:::pitfall[`UPDATE`/`DELETE` without `WHERE` hits the whole table]{level=junior}
The MySQL client has `--safe-updates` to block it; in code, always check the affected row count.
:::

::::deep[CHECK constraints and when to use DELETE, TRUNCATE, DROP]
- Common constraints: `NOT NULL`, `UNIQUE`, `CHECK`.
- `DELETE` when you need a condition or a rollback. `TRUNCATE` to empty a large table (e.g. a staging table). `DROP` when you want the table gone.
- `CHECK (price >= 0)` is only actually enforced from **MySQL 8.0.16**. Older versions parse it and silently ignore it, so bad data still gets in.
::::

### 4.3. Filtering, sorting, aggregating

What you must understand is NULL: three-valued logic, and `WHERE` keeps only TRUE rows.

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

| Trap | Why | Do this |
| --- | --- | --- |
| `NULL = NULL` | Yields UNKNOWN | `IS NULL` |
| `WHERE id NOT IN (SELECT x FROM t)` with one NULL | `id <> NULL` is UNKNOWN: empty | `NOT EXISTS`, `LEFT JOIN ... WHERE right.id IS NULL` |
| `COUNT(col)`, `AVG(score)` | Skip NULL rows; `COUNT(*)` counts every row | Pick the right function |
| `LIKE '%abc'` | A leading wildcard can't use a B+tree index | `LIKE 'abc%'` |
| `LIMIT` without `ORDER BY` | A plan change shifts your pages | `ORDER BY` a unique key (append `id`) |

## 5. Changing the schema once the table has data

**Key idea:** before running `ALTER` in production, know whether it's INSTANT, INPLACE or COPY; for backward-incompatible changes, use expand/contract.

### 5.1. Three ways MySQL runs an ALTER

| Algorithm | What it does | Example | Writes allowed? |
| --- | --- | --- | --- |
| `INSTANT` | Metadata only | Add a column, change a `DEFAULT`, rename a column | Yes |
| `INPLACE` | Rebuilds inside the table | Add a secondary index | Usually |
| `COPY` | Copies into a new table, then renames | Change type (`INT` → `BIGINT`), change charset | **No** |

```sql
-- Fail if INSTANT isn't possible, rather than silently falling back to COPY
ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;

-- Add an index while still allowing INSERT/UPDATE during the build
ALTER TABLE orders ADD INDEX idx_orders_created (created_at), ALGORITHM=INPLACE, LOCK=NONE;

-- Changing the primary key type only works with COPY and blocks writes for the whole copy.
-- Every FK column pointing at orders.id has to change too.
ALTER TABLE orders MODIFY id BIGINT NOT NULL AUTO_INCREMENT;
```

:::pitfall[An "online" ALTER TABLE can still freeze the whole table through a metadata lock]{level=senior}
Even `ALGORITHM=INSTANT` needs an **exclusive metadata lock (MDL)**; if a long transaction holds the MDL, the `ALTER` waits and **every new query** queues behind it. Check `information_schema.innodb_trx` and set `SET SESSION lock_wait_timeout = 5;`.
:::

::::deep[INSTANT by version, metadata locks and PostgreSQL]
- `INSTANT` adds a column at the end from 8.0.12, anywhere from 8.0.29. `INPLACE` also drops a column on versions without INSTANT support.
- A signed `INT` runs out at about 2.1 billion; by the time you're close, changing the type is a `COPY` on your biggest table. That's why the table in 3.2 says `BIGINT` from day one.
- While the `ALTER` waits for the MDL, every new SELECT/UPDATE on the table queues behind it and the application looks down. A short `lock_wait_timeout` makes the `ALTER` give up early and retry.
- The long transaction holds a shared MDL; without a short `lock_wait_timeout`, the `ALTER` holds the queue for a minute.
- Long transactions usually happen by accident (a `@Transactional` method making an HTTP call halfway through, a session someone forgot to commit). Finding them with `innodb_trx` and `pg_stat_activity`, and fixing them: [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim).
- PostgreSQL, same spirit: since PG 11, adding a column with a constant `DEFAULT` is metadata-only; build an index without blocking writes with `CREATE INDEX CONCURRENTLY`; changing `int` to `bigint` still rewrites the whole table.
- Avoiding schema changes (JSON columns, spare columns), online DDL with pt-online-schema-change/gh-ost: [JSON columns, online DDL, data types and views](/en/posts/json-ddl-online-kieu-du-lieu-va-view).
::::

### 5.2. Expand/contract: changing the schema without stopping the system

A rolling deploy runs old and new code side by side, so a migration must suit both. Renaming `fullname` to `display_name` with `RENAME COLUMN` breaks the old code instantly; instead, one deploy per step:

| Step | What to do |
| --- | --- |
| 1. **Expand** | Add a nullable `display_name` column (INSTANT) |
| 2. **Dual-write** | New code writes both `fullname` and `display_name` |
| 3. **Backfill** | `UPDATE ... WHERE id BETWEEN ? AND ? AND display_name IS NULL`, 5,000 rows at a time, pausing so replicas keep up |
| 4. **Switch reads** | Read from `display_name`; add `NOT NULL` if needed |
| 5. **Contract** | Once no code uses `fullname`, drop the old column |

Version migrations with Flyway or Liquibase (`V7__add_display_name.sql`, runs exactly once per environment). Never use `ddl-auto=update` in production ([ORM post](/en/posts/orm-va-jpa)); set `ddl-auto=validate`.

::::deep[Comparing three ways to change a big table's schema]
:::tradeoff[Changing a big table's schema: plain ALTER, an online tool, or expand/contract]{level=senior}
- **Plain `ALTER`:** the simplest. Use it when the operation is `INSTANT`/`INPLACE` without blocking writes, or the table is small enough that the lock time is acceptable.
- **Online tools (gh-ost, pt-online-schema-change):** create a "shadow" table with the new schema, copy data gradually, keep new changes in sync (gh-ost reads the binlog, pt-osc uses triggers), and finally swap names atomically. No long write lock, but double the disk space, hours of runtime and extra load on the DB. Use them for `COPY` operations such as changing a column type.
- **Expand/contract in the application:** several deploys, dual-write code and a backfill job, but every step can be rolled back and running code never breaks. Mandatory for *backward-incompatible* changes like renaming or splitting a column.
:::

Each migration file is reviewed like code. In Spring Boot, `ddl-auto=validate` makes Hibernate only check that entities match the tables.
::::

## Exercises

The solutions were run on MySQL 8.4.

### Exercise 1: Student scores table

**Task:** create a students table with an id (integer PK), name, date of birth, maths score and English score (decimals). Then:

- (a) get the name and maths score of everyone scoring above 8 in maths;
- (b) compute the average maths score;
- (c) set student 1's English score to 9.5;
- (d) delete students with a maths score below 5;
- (e) sort by English score, highest first.

::::deep[Solution to Exercise 1: the SQL and the NULL traps in the results]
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

- `DECIMAL(4,2)` covers 0.00–10.00 with no `FLOAT` rounding error, and the `CHECK` rejects nonsense scores.
- (b) returns `7.42`, which is (8.5 + 4.5 + 9.25) / **3**: `AVG` skips Dung because the score is NULL. To count "no score" as 0, write `AVG(COALESCE(math_score, 0))`. A favourite interview question.
- (d) does **not** delete Dung, because `NULL < 5` is UNKNOWN. Whether that's intended is a question for whoever wrote the requirement.
- (e) adds `student_id` as a tie-breaker so the order is always deterministic on equal scores.
::::

### More practice: SQL exercise sites

Write your answer, run it, then check the solution; also ask "what index would this need with 10 million rows?".

::::deep[Four SQL practice sites and what each is good for]
- [w3resource SQL tutorial](https://www.w3resource.com/sql/tutorials.php): theory plus lots of small exercises per topic.
- [SQLBolt](https://sqlbolt.com/): short interactive lessons with queries you run in the browser. Good for a quick refresher on SELECT, JOIN and GROUP BY.
- [sql-practice.com](https://www.sql-practice.com/): exercises on a hospital database, sorted by difficulty.
- [SQLPad](https://sqlpad.io/): exercises in the style of company interview questions.
::::

## Remember

- [ ] Files fall short: no transactions, constraints or concurrency control.
- [ ] Money `DECIMAL`, ids `BIGINT`, strings `utf8mb4`, points in time in UTC.
- [ ] Short, increasing InnoDB PK: surrogate key, UUID v7/ULID instead of UUID v4.
- [ ] Predict `= NULL`, `NOT IN` with a NULL, `AVG` and `COUNT(col)` on a nullable column.
- [ ] State the `ALGORITHM`; check for long transactions and set `lock_wait_timeout` before an `ALTER`.
- [ ] Renaming or splitting a column during rolling deploys: expand/contract, migrations via Flyway/Liquibase.

## Useful phrases for interviews

- "I'd enforce that rule in the database with a unique constraint, not just in application code."
- "Without an ORDER BY, the result order isn't guaranteed, so pagination wouldn't be deterministic."
- "I keep money in DECIMAL and timestamps in UTC to avoid rounding and time-zone bugs."
- "NULL means unknown, so I compare with IS NULL and I'm careful with NOT IN and with averages over nullable columns."
- "I'd use a surrogate primary key and put a unique constraint on the natural key, like the email."
- "I always set the charset to utf8mb4, because MySQL's utf8 can't store emoji."
- "Before touching a big table in production, I check whether the ALTER can run INSTANT or INPLACE."
- "For a breaking change I'd use expand and contract: add the column, dual-write, backfill, switch reads, then drop the old one."
