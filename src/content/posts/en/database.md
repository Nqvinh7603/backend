---
title: "Databases: choosing data types, primary keys, NULL and schema changes before the table gets big"
description: "A CREATE TABLE written in five minutes stops a whole shop from taking orders five years later. We rebuild the orders table column by column: which types to pick for ids, money, text and time, how NULL hides data, and how to change a big table without freezing it."
date: 2026-11-17
area: database
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [primary-key, data-types, null-handling, ddl, schema-migration, utf8mb4]
---

> **Databases** series: **1. Tables and basic SQL** · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · [3. Normalization](/en/posts/database-phan-2) · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

:::summary
Column types, the primary key and whether a column may be empty are chosen in a few minutes when you create a table, and they cost a lot to change once it is big. Safe defaults are `BIGINT` for ids, `DECIMAL` for money, `utf8mb4` for text, UTC for times, and `NOT NULL` on every required column. When you do have to change something later, split it into small steps, each in its own migration file.
:::

::::sheet
### Why use a DBMS instead of files
A **DBMS** is the software that manages databases, such as MySQL. It has transactions and controls many people writing at once, which plain files don't.

- Duplication: a customer's address is copied into many files.
- Inconsistency: you fix one file and forget the other.
- Concurrent writes: the later writer overwrites the earlier one.
- Crash mid-write: the file is half new, half old.

### Choosing data types for columns
Changing a column's type on a big table is expensive, so choose well early. Use `DECIMAL` for money, `BIGINT` for ids and `utf8mb4` for strings in MySQL.

| Data | Type | Why |
| --- | --- | --- |
| Money | `DECIMAL(12,2)` | `FLOAT`: 0.1 + 0.2 ≠ 0.3 |
| Id | `BIGINT` | `INT` runs out at 2.1 billion |
| Strings | `VARCHAR` + `utf8mb4` | MySQL's `utf8` can't store emoji |
| Timestamps | Store in UTC | MySQL's `TIMESTAMP` ends in 2038 |

### Primary keys in InnoDB
A primary key (PK) is the value that points to exactly one row. InnoDB stores the table in PK order, called the **clustered index**, so the PK should be short and increasing.

```sql
CREATE TABLE person (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  cccd VARCHAR(12) UNIQUE   -- natural key
);
-- random UUID v4: page splits, fragmentation
-- need a UUID: v7 or ULID, BINARY(16)
```

### Comparing with NULL in SQL
NULL means unknown, unlike 0 or an empty string. Comparing with NULL gives UNKNOWN, and `WHERE` keeps only TRUE rows.

| Expression | Result |
| --- | --- |
| `col = NULL` | Never true, use `IS NULL` |
| `NOT IN` with one NULL | Returns no rows, use `NOT EXISTS` |
| `COUNT(col)`, `AVG(col)` | Skip NULL rows |

### ALTER TABLE on a big table
`ALTER TABLE` can block writes for hours if MySQL has to copy a big table. State `ALGORITHM=INSTANT` or `INPLACE` and MySQL returns an error when it can't, instead of switching to COPY.

```mermaid
flowchart TD
  A["ALTER TABLE"] --> B{"Which change?"}
  B -->|"add column, change DEFAULT"| C["INSTANT: metadata only"]
  B -->|"add index"| D["INPLACE: writes usually allowed"]
  B -->|"change type, charset"| E["COPY: copies table, blocks writes"]
```

### Remember
- MySQL is the DBMS, and `shop_db` is a database on it.
- MySQL commits DDL automatically, PostgreSQL can roll most DDL back.
- Rename a column during rolling deploys in several steps (**expand/contract**).
- Manage migrations with Flyway or Liquibase.
### Interview points
- Why not use UUID v4 as the PK? → New rows land in random places and cause page splits.
- What does `NOT IN` with a NULL return? → No rows, since `id <> NULL` is UNKNOWN.
- How do `DELETE`, `TRUNCATE` and `DROP` differ? → `DELETE` removes rows one by one, `TRUNCATE` empties the table, `DROP` removes it.
### Common mistakes
- A quick `ALTER` still freezes the table if a long transaction holds the metadata lock.
- An `UPDATE` or `DELETE` without `WHERE` changes the whole table.
- `LIMIT` without `ORDER BY` has no defined order, so pages repeat or miss rows.
::::

You create your first orders table in five minutes: `id INT`, `total FLOAT`. Five years later, in the middle of a sale night, every insert fails with a duplicate key, because the id has reached 2,147,483,647, the largest number an `INT` can hold. Moving to a wider type means copying a 300 GB table, with no writes for hours.

## Choosing data types: BIGINT, DECIMAL, utf8mb4, UTC

**Use `BIGINT` for ids, `DECIMAL` for money, `utf8mb4` for text and UTC for time. A wrong choice is expensive to fix.**

```sql
-- MySQL 8.4 LTS, InnoDB (session time_zone = '+00:00' to store UTC)
CREATE TABLE orders (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  public_id  BINARY(16)    NOT NULL UNIQUE,      -- UUID v7 generated by the app
  total      DECIMAL(12,2) NOT NULL CHECK (total >= 0),
  status     VARCHAR(20)   NOT NULL DEFAULT 'NEW',
  created_at DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) DEFAULT CHARSET = utf8mb4;

-- PostgreSQL 18 and later
CREATE TABLE orders (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- instead of SERIAL
  public_id  uuid          NOT NULL UNIQUE DEFAULT uuidv7(),
  total      numeric(12,2) NOT NULL CHECK (total >= 0),
  status     varchar(20)   NOT NULL DEFAULT 'NEW',
  created_at timestamptz   NOT NULL DEFAULT now()
);
```

| Column | Choose | If you choose wrong |
| --- | --- | --- |
| `id`, the primary key: points to exactly one row, never repeated, never empty | `BIGINT`, 4 more bytes per row, holds over 9 quintillion | `INT` runs out one day |
| `total` | `DECIMAL(12,2)`: up to 12 digits, 2 after the point, all exact | `FLOAT`, `DOUBLE`: 0.1 + 0.2 gives 0.30000000000000004, and totals drift from the accountant's |
| Character set (MySQL) | `utf8mb4` | `utf8` allows only 3 bytes per character, so an emoji fails with `Incorrect string value` |
| `created_at` | UTC, [converted to local time](https://steelreed.com/en/posts/luu-ngay-gio-trong-database-va-json/) only for display | |

## An increasing primary key and a UUID public_id

**Use an increasing id as the primary key for fast writes, and a UUID as the public id so it is hard to guess.**

| Key | Advantage | Drawback as a primary key or a public id |
| --- | --- | --- |
| Increasing id | New rows always go at the end of the table | `/orders/1042` reveals the next order and how many orders the shop has |
| UUID v4 (128 bits, random) | Any machine can generate one with almost no chance of a duplicate | New rows go into the middle, and writes slow down as the table grows |
| UUID v7 | Starts with the time, so it is almost increasing | |

InnoDB, MySQL's default storage engine, orders rows on disk by primary key, so key order affects write speed. If you really need a UUID as the primary key, choose v7.

## NULL in SQL and the NOT NULL constraint

**NULL means "unknown". Comparing with NULL is also unknown, and `WHERE` silently drops those rows.**

| What you write | Result | Write this instead |
| --- | --- | --- |
| `phone = NULL` | Finds nobody | `phone IS NULL` |
| `phone <> '0900000000'` | Also skips people with no number | |
| `NOT IN` with one NULL in the list | Returns no rows | `NOT EXISTS` |

NULL is different from 0 and from an empty string. A column without `NOT NULL` may be left empty. Allow that only when "unknown" has a real meaning, like the delivery date of an undelivered order.

## ALTER TABLE on a big table and the metadata lock

**`ALTER TABLE` may copy the whole table, or wait for a lock and block every later statement. Set limits first.**

| Situation | What happens | Protection |
| --- | --- | --- |
| Adding a column | MySQL only edits the table's description and finishes at once | |
| Changing a column's type | Copies the whole table and blocks writes meanwhile | `ALGORITHM=INSTANT`: fails if it can't be instant |
| A transaction is open on the table | `ALTER` waits for the lock on the table's description (metadata lock), later statements wait for `ALTER` | `SET SESSION lock_wait_timeout = 5;`: fails after waiting 5 seconds |

During a deploy, old and new code run side by side for a few minutes, so rename a column in several steps (expand/contract):

1. Add the new column, code writes to both.
2. Copy the old data over.
3. Switch the code to read the new column.
4. Drop the old column.

Keep these statements in numbered SQL files, called migrations, so Flyway or Liquibase runs them in order on every machine.

Once you have several tables, [join them](https://steelreed.com/en/posts/database-erd-join-group-by/) in part 2.

## Exercises

### Exercise 1: Find unverified customers when the column has NULLs

The column `email_verified TINYINT NULL` was added two years ago, and 18,000 old accounts still have NULL. An AI writes the query below to send a reminder. It reaches 2,400 people when it should reach 20,400. Where is the bug, what data would reveal it, and how do you fix it?

```sql
SELECT id, email FROM account WHERE email_verified <> 1;
```

::::deep[Solution to Exercise 1]
`NULL <> 1` is unknown, `WHERE` doesn't keep it, and 18,000 rows are left out. To see it, create three rows with `email_verified` set to 1, 0 and NULL. You expect 2 rows back and the query returns 1.

Change the condition to `WHERE email_verified = 0 OR email_verified IS NULL`. The short form is `IS DISTINCT FROM 1` in PostgreSQL and `NOT (email_verified <=> 1)` in MySQL.

For the real fix, notice that NULL here only means "not verified", which is 0. Update the old rows to 0 in batches, then make the column `NOT NULL DEFAULT 0`.
::::

### Exercise 2: ALTER TABLE ADD COLUMN freezes the API

At 14:02 someone runs `ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;`. Four minutes later the API has gone from 80 ms to 30 seconds. `SHOW PROCESSLIST` shows the `ALTER` in `Waiting for table metadata lock` with 212 other statements waiting behind it. The `innodb_trx` table has a transaction that has been open since 13:24 and is sleeping. Why did it freeze, and what do you do first?

::::deep[Solution to Exercise 2]
The transaction from 13:24 still holds a shared lock on the description of `orders`. The `ALTER` needs that lock to itself, so it waits, even though it is INSTANT. Every new statement then queues behind the `ALTER`.

First `KILL` the `ALTER`, and the queue starts moving straight away. Then find the session behind the 13:24 transaction through the `trx_mysql_thread_id` column, and `KILL` it too once you are sure it was forgotten. Before you run the change again, set `SET SESSION lock_wait_timeout = 5;`.

After that, find out who keeps a transaction open for so long. It is often a reporting job, or a `@Transactional` method that calls another service halfway through. The step that runs migrations should check `innodb_trx` first and always use a short `lock_wait_timeout`.
::::

## Useful phrases for interviews

- "I'd enforce that rule in the database with a unique constraint, not just in application code."
- "Without an ORDER BY, the result order isn't guaranteed, so pagination wouldn't be deterministic."
- "I keep money in DECIMAL and timestamps in UTC to avoid rounding and time-zone bugs."
- "NULL means unknown, so I compare with IS NULL and I'm careful with NOT IN and with averages over nullable columns."
- "I'd use a surrogate primary key and put a unique constraint on the natural key, like the email."
- "I always set the charset to utf8mb4, because MySQL's utf8 can't store emoji."
- "Before touching a big table in production, I check whether the ALTER can run INSTANT or INPLACE."
- "For a breaking change I'd use expand and contract: add the column, dual-write, backfill, switch reads, then drop the old one."
