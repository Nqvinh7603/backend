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

Almost every backend boils down to one job: store data correctly, read it back quickly, and keep it intact when many requests touch it at once. That is exactly what a database is for.

This is the first post in the Databases series, and you don't need anything before it. It's about **a single table**: why a database beats plain files, what a DBMS is, tables, data types, primary keys, the SQL command groups, filtering/sorting/aggregating, and the NULL trap. It ends with something the course skips but a senior is expected to know: **how to change a schema when the table already has a hundred million rows and live traffic**. The next post ([ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by)) connects several tables together.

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

One more point the slides skip: a file system has **no transactions**. If your program dies halfway through writing two files, you're left with half new and half old data. A database gives you ACID guarantees ([transactions post](/en/posts/transaction-isolation-locking)) so that can't happen.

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

**Which column type does a Java type end up as?** With JPA/Hibernate ([ORM and JPA](/en/posts/orm-va-jpa)), every Java field is mapped to a column type. This is Hibernate 6's default mapping, plus the MySQL type you get when Hibernate generates the table:

| Java type | Standard SQL type | MySQL | Notes |
| --- | --- | --- | --- |
| `int` / `Integer` | `INTEGER` | `INT` | |
| `long` / `Long` | `BIGINT` | `BIGINT` | The sensible type for ids |
| `short` / `Short`, `byte` / `Byte` | `SMALLINT`, `TINYINT` | `SMALLINT`, `TINYINT` | |
| `float` / `Float`, `double` / `Double` | `FLOAT`, `DOUBLE PRECISION` | `FLOAT`, `DOUBLE` | Never for money |
| `BigDecimal` | `NUMERIC` / `DECIMAL` | `DECIMAL(38,2)` | Declare `@Column(precision = 12, scale = 2)` explicitly |
| `String` | `VARCHAR` | `VARCHAR(255)` | Default length 255, change it with `@Column(length = ...)` |
| `char` / `Character` | `CHAR(1)` | `CHAR(1)` | |
| `boolean` / `Boolean` | `BOOLEAN` | `BIT(1)` | In hand-written migrations `BOOLEAN` (= `TINYINT(1)`) reads fine too; PostgreSQL has a real `boolean` |
| `LocalDate`, `LocalTime` | `DATE`, `TIME` | `DATE`, `TIME` | |
| `LocalDateTime` | `TIMESTAMP` | `DATETIME(6)` | No time zone |
| `Instant`, `OffsetDateTime` | `TIMESTAMP WITH TIME ZONE` | `DATETIME(6)` or `TIMESTAMP(6)` | MySQL can't store the offset, so store UTC by convention; PostgreSQL uses `timestamptz` |
| `UUID` | (not in the standard) | `BINARY(16)` | PostgreSQL has a native `uuid` type |
| `enum` | | `TINYINT` (ORDINAL) or `VARCHAR`/`ENUM` (STRING) | Always use `@Enumerated(EnumType.STRING)`; see [Enums in the database and the API](/en/posts/enum-trong-database-va-api) |
| `byte[]` | `VARBINARY` / `BLOB` | `VARBINARY(255)` | Put large files in object storage and keep only the path in the DB |

:::pitfall[The slides' "Data Types" table lists Hibernate types, not MySQL column types]{level=junior}
The data types slide shows a table of names like `integer`, `long`, `big_decimal`, `yes_no` and `true_false`, each with a Java type and an ANSI SQL type. That's **Hibernate's (version 5) mapping-type table**, not a list of MySQL column types: MySQL has no `yes_no` or `long` column. `yes_no` and `true_false` were Hibernate 5's way of storing a `boolean` as `CHAR(1)` `'Y'/'N'` or `'T'/'F'`. Hibernate 6 dropped those type names in favour of converters: `@Convert(converter = YesNoConverter.class)`, or `TrueFalseConverter` and `NumericBooleanConverter` (package `org.hibernate.type`). When you design a table, think in the DBMS's column types (the table above) and leave the Java mapping to the ORM.
:::

Two string traps in MySQL that almost every project hits once:

:::pitfall[MySQL's `utf8` stores at most 3 bytes per character, so emoji fail]{level=mid}
In MySQL, `utf8` is an alias for `utf8mb3`: at most 3 bytes per character, so it can't store emoji or some rare CJK characters (which need 4 bytes). In strict mode the insert fails with `Incorrect string value`; without strict mode the string gets truncated. Always use `utf8mb4` (the default since MySQL 8.0) for the database, tables, columns and the JDBC connection. Changing the charset of a big table later means copying the whole table.
:::

:::pitfall[The default collation `utf8mb4_0900_ai_ci` treats `e`, `E` and `ê` as equal]{level=mid}
`ai_ci` means accent-insensitive, case-insensitive. So `WHERE name = 'le'` also matches `'Lê'`, and `UNIQUE(email)` rejects `An@x.com` once `an@x.com` exists. For email that's usually what you want; for discount codes, tokens or case-sensitive hashes it isn't. Give columns that need exact comparison the `utf8mb4_bin` (or `utf8mb4_0900_as_cs`) collation. PostgreSQL is the other way round: case-sensitive by default, so for case-insensitive matching use `citext` or a unique index on `lower(email)`.
:::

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
**In InnoDB the primary key *is* the clustered index**: the whole row lives in the leaves of a B+tree ordered by the PK. So the PK should be short and increasing. A random UUID v4 as the PK makes inserts land anywhere in the tree, causing page splits and fragmentation. If you need UUIDs, use UUID v7 or ULID (time-ordered) stored as `BINARY(16)`. More in the [indexes post](/en/posts/database-phan-3).
:::

- The slides use `id VARCHAR(50)` as the PK. It works, but a long string PK bloats every secondary index, because every InnoDB secondary index stores a copy of the PK.

## 4. Talking to the data: SQL

**SQL** (Structured Query Language) is the standard language for nearly every relational DBMS. Think of it as the interpreter between you and the data. Its strengths: it's **standardized** (ANSI/ISO SQL, learn once, use on many systems) and **readable**. Even more important: SQL is **declarative**. You describe *what* you want; *how* to get it (which index, which join order) is the query optimizer's job.

### 4.1. Command groups

| Group | Commands | Purpose |
| --- | --- | --- |
| DDL (Data Definition) | `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `RENAME` | Define structure |
| DML (Data Manipulation) | `INSERT`, `UPDATE`, `DELETE` | Change data |
| DQL (Data Query) | `SELECT` | Read data |
| DCL (Data Control) | `GRANT`, `REVOKE` | Permissions |
| TCL (Transaction Control) | `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` | Manage transactions |

Two notes on the grouping. First, **`RENAME`** is DDL too: it renames a table or column without touching the data.

```sql
RENAME TABLE student TO students;                      -- MySQL
ALTER TABLE students RENAME TO learners;               -- works in MySQL and PostgreSQL
ALTER TABLE learners RENAME COLUMN full_name TO name;  -- MySQL 8+, PostgreSQL
```

A rename in production is fast (metadata only) but instantly breaks every piece of code still using the old name, so it has to go through the expand/contract steps from section 5.2.

Second, there are two conventions: many sources (the course slides included) put `SELECT` under **DML** because it "manipulates" data, while others give it its own group, **DQL**, as in the table above. You'll hear both in interviews; what matters is knowing that `SELECT` only reads and never changes data.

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


## 5. Changing the schema once the table has data

`ALTER TABLE` on a table with a few hundred rows takes milliseconds. The same statement on a 100-million-row `orders` table under live traffic can block every write for hours. The course only teaches the `ALTER` syntax; this section is what you need to know before running it in production.

### 5.1. Three ways MySQL runs an ALTER

| Algorithm | What it does | Example operations | Concurrent writes? |
| --- | --- | --- | --- |
| `INSTANT` | Changes metadata only, data untouched | Add a column (at the end from 8.0.12, anywhere from 8.0.29), change a `DEFAULT`, rename a column | Yes |
| `INPLACE` | Rebuilds structures inside the table | Add a secondary index, drop a column on versions without INSTANT support | Usually |
| `COPY` | Creates a new table, copies every row, then renames | Change a column type (`INT` → `BIGINT`), change the charset | **No** |

A safety habit: state the algorithm you expect. If MySQL can't do it that way, the statement fails immediately instead of quietly copying the whole table and blocking writes.

```sql
-- Fail if INSTANT isn't possible, rather than silently falling back to COPY
ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;

-- Add an index while still allowing INSERT/UPDATE during the build
ALTER TABLE orders ADD INDEX idx_orders_created (created_at), ALGORITHM=INPLACE, LOCK=NONE;

-- Changing the primary key type only works with COPY and blocks writes for the whole copy.
-- Every FK column pointing at orders.id has to change too.
ALTER TABLE orders MODIFY id BIGINT NOT NULL AUTO_INCREMENT;
```

This is why the table in 3.2 says to use `BIGINT` for ids from day one: a signed `INT` runs out at about 2.1 billion, and by the time you're close, changing the type is a `COPY` on the biggest table you have.

:::pitfall[An "online" ALTER TABLE can still freeze the whole table through a metadata lock]{level=senior}
Every `ALTER TABLE`, even `ALGORITHM=INSTANT`, needs an **exclusive metadata lock (MDL)** for a brief moment. If a long-running transaction has read that table (it holds a shared MDL until it commits), the `ALTER` has to wait. Worse: while the `ALTER` waits, **every new SELECT/UPDATE** on the table queues up behind it, and the application looks like it's down. To prevent it: check for long transactions before migrating (`information_schema.innodb_trx`), and set `SET SESSION lock_wait_timeout = 5;` so the `ALTER` gives up early and retries instead of holding the queue for a minute.
:::

PostgreSQL has its own rules, but the spirit is the same: since PG 11, adding a column with a constant `DEFAULT` is metadata-only; build an index without blocking writes with `CREATE INDEX CONCURRENTLY`; changing `int` to `bigint` still rewrites the whole table.

Ways to avoid schema changes (JSON columns, spare columns), online DDL with pt-online-schema-change/gh-ost, and the metadata-lock trap are covered in more depth in [JSON columns, online DDL, data types and views](/en/posts/json-ddl-online-kieu-du-lieu-va-view).

### 5.2. Expand/contract: changing the schema without stopping the system

During a rolling deploy, **old and new code run side by side** for a few minutes. So a migration has to work with both versions. Renaming `fullname` to `display_name` with a single `RENAME COLUMN` breaks the old code instantly. The safe way splits it into steps, one deploy each:

1. **Expand:** add a nullable `display_name` column (INSTANT).
2. **Dual-write:** the new code writes both `fullname` and `display_name`.
3. **Backfill:** copy old data across in small batches, e.g. `UPDATE ... WHERE id BETWEEN ? AND ? AND display_name IS NULL` 5,000 rows at a time, pausing between batches so replicas can keep up.
4. **Switch reads:** the code reads from `display_name`; add `NOT NULL` if needed.
5. **Contract:** once no code uses `fullname`, drop the old column.

:::tradeoff[Changing a big table's schema: plain ALTER, an online tool, or expand/contract]{level=senior}
- **Plain `ALTER`:** the simplest. Use it when the operation is `INSTANT`/`INPLACE` without blocking writes, or the table is small enough that the lock time is acceptable.
- **Online tools (gh-ost, pt-online-schema-change):** create a "shadow" table with the new schema, copy data gradually, keep new changes in sync (gh-ost reads the binlog, pt-osc uses triggers), and finally swap names atomically. No long write lock, but double the disk space, hours of runtime and extra load on the DB. Use them for `COPY` operations such as changing a column type.
- **Expand/contract in the application:** several deploys, dual-write code and a backfill job, but every step can be rolled back and running code never breaks. Mandatory for *backward-incompatible* changes like renaming or splitting a column.
:::

Finally, migrations must be **versioned** like code: use Flyway or Liquibase so each change is a `V7__add_display_name.sql` file that gets reviewed and runs exactly once on every environment. Don't let Hibernate's `ddl-auto=update` modify the production schema (more in the [ORM post](/en/posts/orm-va-jpa)).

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

### More practice: SQL exercise sites

The slides recommend four places to practise SQL beyond the course exercises:

- [w3resource SQL tutorial](https://www.w3resource.com/sql/tutorials.php): theory plus lots of small exercises per topic.
- [SQLBolt](https://sqlbolt.com/): short interactive lessons with queries you run in the browser. Good for a quick refresher on SELECT, JOIN and GROUP BY.
- [sql-practice.com](https://www.sql-practice.com/): exercises on a hospital database, sorted by difficulty.
- [SQLPad](https://sqlpad.io/): exercises in the style of company interview questions.

What works best: write your answer first, run it, and only then look at the solution; for each one, also ask yourself "what index would this need with 10 million rows?".


## Interview questions

### Junior

:::interview[How is a primary key different from a unique key?]{level=junior}
Both prevent duplicates. A PK can't be NULL and there's only one per table. You can have many unique keys per table and (in MySQL/Postgres) they allow multiple NULLs. In InnoDB the PK is also the clustered index that determines how rows are laid out on disk.
:::

:::interview[DELETE vs TRUNCATE vs DROP?]{level=junior}
`DELETE` removes rows matching a condition, logs each one, can be rolled back and fires triggers. `TRUNCATE` removes all rows very quickly and resets auto-increment; in MySQL it's DDL, so no rollback. `DROP` removes the table and its structure.
:::

:::interview[Why use a database instead of storing data in files yourself?]{level=junior}
Files lead to redundancy and inconsistency (the same data copied in several places), every query means writing code by hand, permissions only work per file, and concurrent writers overwrite each other. Most importantly, files have no transactions: crash halfway and you're left with half old, half new data. A DBMS gives you a query language, constraints, fine-grained permissions, concurrency control, ACID, and backup/recovery.
:::

:::interview[How do `CHAR`, `VARCHAR` and `TEXT` differ?]{level=junior}
`CHAR(n)` is fixed-length and pads shorter values with spaces; it suits fixed-size codes like a country code `CHAR(2)`. `VARCHAR(n)` is variable-length with a 1–2 byte length prefix; it's the default choice for bounded strings. `TEXT` is for long strings; in MySQL it can't be fully indexed (you need a prefix index), can't have a literal `DEFAULT`, and may be stored off the main data page. In PostgreSQL, `TEXT` and `VARCHAR` perform the same.
:::

:::interview[What column types do `boolean`, `BigDecimal` and `Instant` fields become in MySQL?]{level=junior}
Hibernate 6 defaults: `boolean` becomes `BIT(1)` (hand-written migrations often use `BOOLEAN` = `TINYINT(1)`), `BigDecimal` becomes `DECIMAL(38,2)`, so always declare `precision`/`scale` for money, and `Instant` becomes `DATETIME(6)`/`TIMESTAMP(6)` with the convention of storing UTC, since MySQL can't keep the offset (PostgreSQL has `timestamptz`). `String` defaults to `VARCHAR(255)`, and enums should be stored as strings with `EnumType.STRING`. Names like `yes_no` and `true_false` are Hibernate 5 mapping types, not column types.
:::

### Mid

:::interview[What's the trap with `NOT IN`?]{level=mid}
If the subquery returns even one NULL, `x NOT IN (...)` becomes UNKNOWN for every x and the result is empty. Use `NOT EXISTS` or `LEFT JOIN ... WHERE right.id IS NULL` (an anti-join) instead.
:::

:::interview[What does `AVG(score)` return on a column with NULLs?]{level=mid}
Aggregates ignore NULL, so `AVG` divides by the number of rows **that have a score**, not by the total row count. Four students where one has no score yet gives an average over three. If the business treats "no score" as 0, write `AVG(COALESCE(score, 0))`. Likewise, `COUNT(score)` differs from `COUNT(*)`. The question checks whether you understand that NULL means "unknown", not 0.
:::

:::interview[What's the difference between `utf8` and `utf8mb4` in MySQL?]{level=mid}
MySQL's `utf8` is really `utf8mb3`, at most 3 bytes per character, so it can't store emoji and some rare characters that need 4 bytes. `utf8mb4` is real UTF-8 and the default since MySQL 8.0. Set `utf8mb4` at every layer: database, table, column and connection. Also watch the default collation `utf8mb4_0900_ai_ci`, which is case- and accent-insensitive and affects comparisons and unique constraints.
:::

### Senior

:::interview[Choosing a primary key: auto-increment, UUID v4 or UUID v7/ULID?]{level=senior}
Auto-increment: small and increasing, ideal for a clustered index; but it leaks record counts, can't be generated client-side, and makes merging shards awkward. UUID v4: can be generated anywhere, but it's random, so inserts scatter across the B+tree, causing page splits and poor buffer pool usage, and its 16 bytes are repeated in every secondary index. UUID v7/ULID have a time prefix, so they stay roughly increasing while remaining globally unique. Store them as `BINARY(16)` (MySQL) or `uuid` (Postgres), never `VARCHAR(36)`.
:::

:::interview[What types do you use for money and for time?]{level=senior}
Money: `DECIMAL` (or an integer in the smallest unit, like cents), never FLOAT/DOUBLE because of binary rounding. Time: store UTC. In MySQL, `DATETIME` has no time zone (the application must guarantee UTC), while `TIMESTAMP` converts but stops at 2038. In Postgres, use `timestamptz`. On the Java side map to `Instant`/`OffsetDateTime`, not `LocalDateTime`, for absolute points in time.
:::

:::interview[How do you add a column or change a column type on a 100-million-row table without downtime?]{level=senior}
First, find out what kind of operation it is: adding a column or changing a default is `INSTANT`; adding an index is `INPLACE` without blocking writes; changing a column type is `COPY` and blocks writes. State `ALGORITHM=INSTANT`/`LOCK=NONE` so MySQL errors out instead of silently copying the table, and set a low `lock_wait_timeout`, because the `ALTER` still needs a metadata lock for a moment. For `COPY` operations, use gh-ost or pt-online-schema-change. For backward-incompatible changes (renaming or splitting a column), use expand/contract: add the new column, dual-write, backfill in batches, switch reads, then drop the old one. All of it managed with Flyway/Liquibase.
:::

## Useful phrases for interviews

- "I'd enforce that rule in the database with a unique constraint, not just in application code."
- "Without an ORDER BY, the result order isn't guaranteed, so pagination wouldn't be deterministic."
- "I keep money in DECIMAL and timestamps in UTC to avoid rounding and time-zone bugs."
- "NULL means unknown, so I compare with IS NULL and I'm careful with NOT IN and with averages over nullable columns."
- "I'd use a surrogate primary key and put a unique constraint on the natural key, like the email."
- "I always set the charset to utf8mb4, because MySQL's utf8 can't store emoji."
- "Before touching a big table in production, I check whether the ALTER can run INSTANT or INPLACE."
- "For a breaking change I'd use expand and contract: add the column, dual-write, backfill, switch reads, then drop the old one."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
