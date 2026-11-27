---
title: "Databases: choosing data types, primary keys, NULL and schema changes before the table gets big"
description: "Why an INT id, FLOAT money, utf8 strings or a UUID v4 primary key, picked in five minutes, cost a whole night to fix once the table has billions of rows. Data types, primary keys, NULL, the SQL command groups and safe schema changes on MySQL 8.4 and PostgreSQL, plus how to review AI-written migrations."
date: 2026-11-17
area: database
level: junior
kind: concept
series: backend-fundamentals
tags: [primary-key, data-types, null-handling, ddl, schema-migration, utf8mb4]
---

> **Databases** series: **1. Tables and basic SQL** · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

:::summary
```mermaid
flowchart LR
  A["CREATE TABLE: types, keys, NULL"] --> B["5 years: 2 billion rows"]
  B --> C["Changing a type = copying the whole table"]
  A --> D["Right from the start: ALTER only touches metadata"]
```

- A column type is a promise that's hard to change: money `DECIMAL`, ids `BIGINT`, strings `utf8mb4`, timestamps in UTC.
- InnoDB: the primary key is the clustered index, so keep it short and increasing; if you need a UUID, use v7, not v4.
- NULL means "unknown": `= NULL` is never true, and `<>` and `NOT IN` silently drop NULL rows.
- `ALTER TABLE` runs as INSTANT, INPLACE or COPY; state the `ALGORITHM`, and remember a long transaction holding a metadata lock still freezes the table.
- Renaming or splitting a column during a rolling deploy: expand/contract through Flyway or Liquibase, never `ddl-auto=update`.

**Read on if:** you are about to review an AI-written migration, or choose the id type for a table that will grow.
:::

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

## 1. The real problem

A shop has run for 5 years with `orders.id INT`. On a sale night the id hits 2,147,483,647 and every new INSERT fails with a duplicate key. Moving to `BIGINT` means copying a 300 GB table, blocking writes for hours.

## 2. Why a wrong choice at CREATE TABLE is so expensive to fix

**Key idea:** types and keys decide how the data sits on disk; changing them rewrites every row and every index.

```mermaid
flowchart LR
  D["Day 1: CREATE TABLE, 0 rows"] --> G["Year 5: 2 billion rows, 6 indexes"]
  G --> X["ALTER to change the type: COPY the whole table, writes blocked"]
```

Not just MySQL: PostgreSQL rewrites the whole table to turn `int` into `bigint`, and a Java `int` or Go `int32` overflows at the same 2^31 − 1.

| Wrong choice | Symptom | Root cause |
| --- | --- | --- |
| `id INT` | INSERT fails at 2,147,483,647 | a signed `INT` is only 4 bytes |
| Money as `FLOAT`/`DOUBLE` | reconciliation off by a few cents | 0.1 + 0.2 ≠ 0.3 in binary |
| Charset `utf8` | emoji fail with `Incorrect string value` | MySQL's `utf8` is `utf8mb3`, 3 bytes per character |
| `ai_ci` collation for discount codes | two different codes treated as duplicates | ignores case and accents |
| UUID v4 primary key | INSERTs slow down, indexes bloat | writes land at random places in the B+tree |
| Nullable column | `<>`, `NOT IN` lose rows | comparing with NULL yields UNKNOWN |

::::deep[Foundations: why not files, what a DBMS is, a short history]
**Key idea:** above all, files have no transactions: crash halfway through writing two files and you're left with half new, half old data.

| Problem | Example |
| --- | --- |
| **Data redundancy** | Customer address copied into many files |
| **Data inconsistency** | Fix one file, forget the other |
| **Difficult data access** | Every question means writing filtering code |
| **Weak security** | Permissions only per file |
| **Difficult concurrent access** | Two processes overwrite each other |

A database gives you ACID ([transactions post](/en/posts/transaction-isolation-locking)) so that can't happen.

**Concrete examples for each file problem**

- Redundancy: the customer's address is copied into the orders, invoices and shipping files; update one and they disagree.
- Access: "Every order over 1M in March" means writing code to read and filter every line.
- Security: you can't "show the name but hide the salary".
- Concurrency: two processes write the same file and one overwrites the other's lines.

**Data, database, DBMS**

**Key idea:** *MySQL is a DBMS; `shop_db` is a database running on it*; in an interview, be precise.

Data is raw information; a database is data organized in a model; a DBMS is the software that manages it.

- Models: tables, JSON documents, key-value pairs, graphs... MySQL uses tables, MongoDB uses JSON/BSON documents.
- A DBMS (Database Management System) defines the model, provides a query language (SQL for relational systems), and handles permissions, concurrency, backup/recovery, and logging so it survives crashes.
- Examples: MySQL, PostgreSQL, SQL Server, Oracle (relational); MongoDB (document); Redis (key-value).
- People say "database" when they mean the DBMS.

**A short history**

The date to remember: 1970, when Ted Codd at IBM published the relational model, the foundation of SQL.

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

## 3. Mental model

**Key idea:** each column is a promise about its domain, its maximum growth and how it compares. Promise tightly from the start (`NOT NULL`, `CHECK`, a wide enough type): loosening is cheaper than tightening.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `BIGINT` for ids | the table may grow large, or you're unsure | a small lookup table (`SMALLINT`) |
| `DECIMAL(p, s)` | money, quantities that must be exact | measurements that tolerate error (`DOUBLE`) |
| Surrogate PK + `UNIQUE` natural key | most business tables | an N–M join table (composite PK of two foreign keys) |
| UUID v7 or ULID, `BINARY(16)` | ids generated in many places, or exposed in URLs | one database, internal ids |
| Allowing NULL | "unknown" really differs from "none" | a sensible default exists: `NOT NULL DEFAULT` |

## 4. In SQL: MySQL 8.4 and PostgreSQL

**Key idea:** the same table for two DBMSs; they differ in id generation, time types and charset.

```sql
-- MySQL 8.4 LTS, InnoDB (session time_zone = '+00:00' to store UTC)
CREATE TABLE orders (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  public_id  BINARY(16)    NOT NULL UNIQUE,      -- UUID v7 generated by the app
  total      DECIMAL(12,2) NOT NULL CHECK (total >= 0),
  status     VARCHAR(20)   NOT NULL DEFAULT 'NEW',
  created_at DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) DEFAULT CHARSET = utf8mb4;

-- PostgreSQL 18 or later
CREATE TABLE orders (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- instead of SERIAL
  public_id  uuid          NOT NULL UNIQUE DEFAULT uuidv7(),
  total      numeric(12,2) NOT NULL CHECK (total >= 0),
  status     text          NOT NULL DEFAULT 'NEW',
  created_at timestamptz   NOT NULL DEFAULT now()
);
```

PostgreSQL uses a standard SQL identity column instead of `SERIAL`; `GENERATED ALWAYS` rejects hand-written ids unless the INSERT says `OVERRIDING SYSTEM VALUE`.

Other stacks: JPA `@GeneratedValue(strategy = IDENTITY)` disables batch inserts, so on PostgreSQL prefer `SEQUENCE`; Node `pg` returns `numeric` as a string.

::::deep[Tables, MySQL data types and two string traps]
A table looks like an Excel sheet, but the DBMS enforces column types and gives you constraints (NOT NULL, UNIQUE, CHECK, FOREIGN KEY), indexes and transactions.

- **Table**: a collection of related data. **Column**: an attribute with a name and a type. **Row** (record): one entry.
- Constraints are rules the DBMS checks for you. A relational database is, at heart, a set of tables linked to each other.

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

::::deep[Primary keys: natural or surrogate, UUIDs, PostgreSQL identity]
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


- A natural key has business meaning but tends to be "immutable until it isn't" (users change their email). A surrogate key has no meaning.
- **In InnoDB the primary key *is* the clustered index**: the whole row lives in the leaves of a B+tree ordered by the PK. A random UUID v4 makes inserts land anywhere in the tree, causing page splits and fragmentation. More in the [indexes post](/en/posts/database-phan-3).
- PostgreSQL: identity columns exist since PG 10 and are the recommended replacement for `SERIAL`/`BIGSERIAL` (which are just a sequence plus `DEFAULT nextval(...)`, behaving like `BY DEFAULT`). An identity column is `NOT NULL` automatically, but still needs `PRIMARY KEY` or `UNIQUE` to be unique.
- PostgreSQL 18 added `uuidv7()` (and `uuidv4()`, an alias of `gen_random_uuid()`), so the database itself can generate ordered UUIDs. The current release is PostgreSQL 19 (out 19 November 2026); both 18 and 19 have the function.
::::

::::deep[SQL command groups, CRUD and DELETE, TRUNCATE, DROP]
**Key idea:** SQL is **declarative**: you say *what* you want, and the query optimizer decides *how* to get it (which index, which join order).

| Group | Commands | Purpose |
| --- | --- | --- |
| DDL (Data Definition) | `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `RENAME` | Define structure |
| DML (Data Manipulation) | `INSERT`, `UPDATE`, `DELETE` | Change data |
| DQL (Data Query) | `SELECT` | Read data |
| DCL (Data Control) | `GRANT`, `REVOKE` | Permissions |
| TCL (Transaction Control) | `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT` | Manage transactions |

**`RENAME`** is metadata-only and fast, but instantly breaks code using the old name: go through expand/contract (the Expand/contract fold in section 4).

MySQL DDL commits implicitly (you can't roll back an `ALTER TABLE`); PostgreSQL has transactional DDL.

- SQL's other strengths: it's **standardized** (ANSI/ISO SQL, learn once, use on many systems) and **readable**.
- Many sources put `SELECT` under **DML**; others give it its own group, **DQL**. What matters is that `SELECT` only reads.
- MySQL implicitly commits the open transaction on DDL (`CREATE`, `ALTER`, `DROP`...). PostgreSQL's transactional DDL is very handy for migrations.

```sql
RENAME TABLE student TO students;                      -- MySQL
ALTER TABLE students RENAME TO learners;               -- works in MySQL and PostgreSQL
ALTER TABLE learners RENAME COLUMN full_name TO name;  -- MySQL 8+, PostgreSQL
```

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

- Common constraints: `NOT NULL`, `UNIQUE`, `CHECK`.
- `DELETE` when you need a condition or a rollback. `TRUNCATE` to empty a large table (e.g. a staging table). `DROP` when you want the table gone.
- `CHECK (price >= 0)` is only actually enforced from **MySQL 8.0.16**. Older versions parse it and silently ignore it, so bad data still gets in.
::::

::::deep[Filtering, sorting, aggregating and the NULL traps]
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
::::

::::deep[ALTER on MySQL: INSTANT, INPLACE, COPY and metadata locks]
**Key idea:** before running `ALTER` in production, know whether it's INSTANT, INPLACE or COPY; for backward-incompatible changes, use expand/contract.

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

- `INSTANT` adds a column at the end from 8.0.12, anywhere from 8.0.29. `INPLACE` also drops a column on versions without INSTANT support.
- A signed `INT` runs out at about 2.1 billion; by the time you're close, changing the type is a `COPY` on your biggest table. That's why you pick `BIGINT` from day one.
- While the `ALTER` waits for the MDL, every new SELECT/UPDATE on the table queues behind it and the application looks down. A short `lock_wait_timeout` makes the `ALTER` give up early and retry.
- The long transaction holds a shared MDL; without a short `lock_wait_timeout`, the `ALTER` holds the queue for a minute.
- Long transactions usually happen by accident (a `@Transactional` method making an HTTP call halfway through, a session someone forgot to commit). Finding them with `innodb_trx` and `pg_stat_activity`, and fixing them: [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim).
- PostgreSQL, same spirit: since PG 11, adding a column with a constant `DEFAULT` is metadata-only; build an index without blocking writes with `CREATE INDEX CONCURRENTLY`; changing `int` to `bigint` still rewrites the whole table.
- Avoiding schema changes (JSON columns, spare columns), online DDL with pt-online-schema-change/gh-ost: [JSON columns, online DDL, data types and views](/en/posts/json-ddl-online-kieu-du-lieu-va-view).
::::

::::deep[Expand/contract and three ways to change a big table's schema]
A rolling deploy runs old and new code side by side, so a migration must suit both. Renaming `fullname` to `display_name` with `RENAME COLUMN` breaks the old code instantly; instead, one deploy per step:

| Step | What to do |
| --- | --- |
| 1. **Expand** | Add a nullable `display_name` column (INSTANT) |
| 2. **Dual-write** | New code writes both `fullname` and `display_name` |
| 3. **Backfill** | `UPDATE ... WHERE id BETWEEN ? AND ? AND display_name IS NULL`, 5,000 rows at a time, pausing so replicas keep up |
| 4. **Switch reads** | Read from `display_name`; add `NOT NULL` if needed |
| 5. **Contract** | Once no code uses `fullname`, drop the old column |

Version migrations with Flyway or Liquibase (`V7__add_display_name.sql`, runs exactly once per environment). Never use `ddl-auto=update` in production ([ORM post](/en/posts/orm-va-jpa)); set `ddl-auto=validate`.

:::tradeoff[Changing a big table's schema: plain ALTER, an online tool, or expand/contract]{level=senior}
- **Plain `ALTER`:** the simplest. Use it when the operation is `INSTANT`/`INPLACE` without blocking writes, or the table is small enough that the lock time is acceptable.
- **Online tools (gh-ost, pt-online-schema-change):** create a "shadow" table with the new schema, copy data gradually, keep new changes in sync (gh-ost reads the binlog, pt-osc uses triggers), and finally swap names atomically. No long write lock, but double the disk space, hours of runtime and extra load on the DB. Use them for `COPY` operations such as changing a column type.
- **Expand/contract in the application:** several deploys, dual-write code and a backfill job, but every step can be rolled back and running code never breaks. Mandatory for *backward-incompatible* changes like renaming or splitting a column.
:::

Each migration file is reviewed like code. In Spring Boot, `ddl-auto=validate` makes Hibernate only check that entities match the tables.
::::

## 5. Working with AI

**Key idea:** an AI-written migration runs fine on an empty table on a dev machine; the bugs only show once the table is big: types too narrow, NULLs, table locks during `ALTER`.

**Hand to the AI:** a draft Flyway migration, sample data with edge cases (NULL, emoji, fractional amounts), looking up the `ALTER` algorithm per version (then check the docs).

**Check in AI-written code:**

- [ ] Ids of tables that may grow are `BIGINT`, including every foreign key column pointing at them.
- [ ] Money is `DECIMAL`/`numeric`, never `FLOAT`/`DOUBLE`.
- [ ] Charset `utf8mb4`, no `utf8`; token columns use `utf8mb4_bin`.
- [ ] Every nullable column has a reason; queries on it don't use `<>`/`NOT IN` and forget NULL.
- [ ] `ALTER` on a big table states `ALGORITHM`/`LOCK` and sets a short `lock_wait_timeout`.
- [ ] Renaming or dropping a column follows expand/contract, not in the same deploy as the new code.
- [ ] PostgreSQL: ids use `GENERATED ... AS IDENTITY`; indexes on big tables are built with `CREATE INDEX CONCURRENTLY`.

**Sample prompt:**

```text
Write a Flyway migration (MySQL 8.4) for the change below on the orders table
(400 million rows, 6 indexes, 300 writes/second). Before giving me code:
1. For each new column: type, NULL or NOT NULL, the largest value after 10 years.
2. For each ALTER: INSTANT, INPLACE or COPY on 8.4, whether it blocks writes, with a doc link.
3. If the change is not backward compatible, split it into expand/contract steps.
4. List existing queries whose results could change because of a new nullable column.
5. Include a query that checks for long transactions before running (information_schema.innodb_trx).
```

## 6. Exercises for the AI era

**Key idea:** review AI-written SQL and schemas by asking "what happens with NULLs and 2 billion rows".

### Exercise 1: Review the "customers who haven't verified their email" query

The AI wrote a query for a verification reminder mailing and called it "simple, works". The `email_verified TINYINT NULL` column was added two years ago; 18,000 old accounts are NULL. The mail reached 2,400 people instead of 20,400. Find the bug, give the proof data, fix it.

```sql
SELECT id, email FROM account WHERE email_verified <> 1;
```

::::deep[Solution to Exercise 1]
- **Bug:** for old accounts, `NULL <> 1` is UNKNOWN, and `WHERE` keeps only TRUE rows. 18,000 rows drop out.
- **Proof data:** three rows with `email_verified` of 1, 0 and NULL. Expected 2 rows; actual 1.
- **Fix the query:** `WHERE email_verified = 0 OR email_verified IS NULL`. Shorter in MySQL: `WHERE NOT (email_verified <=> 1)` (`<=>` is the NULL-safe comparison); in PostgreSQL: `WHERE email_verified IS DISTINCT FROM 1`.
- **Fix the root cause:** NULL here doesn't mean "unknown", it means "not verified". Backfill it to 0 in batches, then make the column `NOT NULL DEFAULT 0`. From then on every `<>` query is correct.
::::

### Exercise 2: Choose the primary key for `orders`

50 million rows a year, 6 secondary indexes, the order code shows up in URLs. The AI offers: (A) `id BIGINT AUTO_INCREMENT`; (B) `id CHAR(36)` holding a UUID v4 "so order numbers don't leak". Choose, give your reasons and when the choice would change.

::::deep[Solution to Exercise 2]
- **(B) is expensive in InnoDB:** the PK is the clustered index and every secondary index stores a copy of it. `CHAR(36)` costs at least 36 bytes per copy (a BIGINT is 8), times 6 indexes; random UUID v4 values make INSERTs land all over the tree, causing page splits.
- **Choose (A) as the PK**, and add `public_id BINARY(16) UNIQUE` holding a UUID v7 for URLs (as in section 4): no leaked order count, and the PK stays 8 bytes and increasing.
- **The choice changes** when ids must be generated in many places before reaching the database (several services, offline clients, merging data from several regions). Then use a UUID v7 as the PK, stored as `BINARY(16)` on MySQL or as `uuid` with `uuidv7()` on PostgreSQL 18+.
::::

### Exercise 3: Read an incident

At 14:02 you run `ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;`. By 14:06 API p99 has gone from 80 ms to 30 seconds and the connection pool is exhausted. `SHOW PROCESSLIST`: the `ALTER` is in `Waiting for table metadata lock`, with 212 other queries waiting behind it. `information_schema.innodb_trx` shows one transaction open since 13:24, sleeping. Diagnose it, say what to do in 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- **Diagnosis:** INSTANT only changes metadata but still needs an exclusive metadata lock. The transaction open since 13:24 holds a shared MDL on `orders`, the `ALTER` waits, and every new query queues behind the `ALTER`.
- **15 minutes:** `KILL` the `ALTER` so the queue drains at once; find the 13:24 transaction's session through `innodb_trx.trx_mysql_thread_id` and `KILL` it if it's an abandoned session. Rerun the `ALTER` with `SET SESSION lock_wait_timeout = 5;` and retry a few times.
- **Root fix:** find what opens long transactions (a report job holding one open, an `@Transactional` method calling HTTP in the middle; see [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim)). Add an `innodb_trx` check and a short default `lock_wait_timeout` to the migration pipeline.
::::

### Hands-on: the student scores table

The solutions were run on MySQL 8.4.

**Task:** create a students table with an id (integer PK), name, date of birth, maths score and English score (decimals). Then:

- (a) get the name and maths score of everyone scoring above 8 in maths;
- (b) compute the average maths score;
- (c) set student 1's English score to 9.5;
- (d) delete students with a maths score below 5;
- (e) sort by English score, highest first.

::::deep[Solution: the SQL and the NULL traps in the results]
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

Write your answer, run it, then check the solution; also ask "what index would this need with 10 million rows?".

::::deep[Four SQL practice sites and what each is good for]
- [w3resource SQL tutorial](https://www.w3resource.com/sql/tutorials.php): theory plus lots of small exercises per topic.
- [SQLBolt](https://sqlbolt.com/): short interactive lessons with queries you run in the browser. Good for a quick refresher on SELECT, JOIN and GROUP BY.
- [sql-practice.com](https://www.sql-practice.com/): exercises on a hospital database, sorted by difficulty.
- [SQLPad](https://sqlpad.io/): exercises in the style of company interview questions.
::::

## Remember

- [ ] Files lack transactions, constraints and concurrency control; MySQL is a DBMS, `shop_db` is a database.
- [ ] Money `DECIMAL`, ids `BIGINT`, strings `utf8mb4`, timestamps stored in UTC.
- [ ] InnoDB PKs short and increasing: surrogate keys, UUID v7/ULID instead of UUID v4; PostgreSQL uses identity columns.
- [ ] Predict `= NULL`, `<>` and `NOT IN` on nullable columns, and how `AVG` and `COUNT(col)` skip NULL.
- [ ] State the `ALGORITHM`; check for long transactions and set `lock_wait_timeout` before an `ALTER`.
- [ ] Renaming or splitting a column during a rolling deploy: expand/contract, migrations through Flyway/Liquibase.
- [ ] Review AI-written migrations against the checklist in section 5.

References (checked November 2026): [PostgreSQL: versions](https://www.postgresql.org/support/versioning/), [PostgreSQL: identity columns](https://www.postgresql.org/docs/current/ddl-identity-columns.html), [PostgreSQL: UUID functions](https://www.postgresql.org/docs/current/functions-uuid.html), [MySQL: LTS and Innovation](https://dev.mysql.com/doc/refman/9.7/en/mysql-releases.html).

## Useful phrases for interviews

- "I'd enforce that rule in the database with a unique constraint, not just in application code."
- "Without an ORDER BY, the result order isn't guaranteed, so pagination wouldn't be deterministic."
- "I keep money in DECIMAL and timestamps in UTC to avoid rounding and time-zone bugs."
- "NULL means unknown, so I compare with IS NULL and I'm careful with NOT IN and with averages over nullable columns."
- "I'd use a surrogate primary key and put a unique constraint on the natural key, like the email."
- "I always set the charset to utf8mb4, because MySQL's utf8 can't store emoji."
- "Before touching a big table in production, I check whether the ALTER can run INSTANT or INPLACE."
- "For a breaking change I'd use expand and contract: add the column, dual-write, backfill, switch reads, then drop the old one."

