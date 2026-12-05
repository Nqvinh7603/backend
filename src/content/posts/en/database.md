---
title: "Databases: choosing data types, primary keys, NULL and schema changes before the table gets big"
description: "Why an INT id, FLOAT money, utf8 strings or a UUID v4 primary key, picked in five minutes, cost a whole night to fix once the table has billions of rows. Data types, primary keys, NULL, the SQL command groups and safe schema changes on MySQL 8.4 and PostgreSQL, plus how to review AI-written migrations."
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
```mermaid
flowchart LR
  A["CREATE TABLE: pick types, keys, NULL"] --> B["5 years: 2 billion rows"]
  B --> C["Changing a type = copying the whole table"]
  A --> D["Right from day one: ALTER only touches metadata"]
```

- Column types are promises that are hard to change: money `DECIMAL`, ids `BIGINT`, strings `utf8mb4`, instants in UTC.
- InnoDB: the primary key is the clustered index, so keep it short and increasing; if you need UUIDs, use v7, not v4.
- NULL means "unknown": `= NULL` is never true, and `<>` and `NOT IN` silently drop NULL rows.
- `ALTER TABLE` runs as INSTANT, INPLACE or COPY; a long transaction holding a metadata lock still freezes the table.
- Renaming or splitting columns during rolling deploys: expand/contract through Flyway or Liquibase, never `ddl-auto=update`.

**Read on if:** you're about to review an AI-written migration, or choose the id type for a table that will grow.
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

## 1. The problem

A shop has run for 5 years with `orders.id INT`. On a sale night the id hits 2,147,483,647 and every new INSERT fails with a duplicate key. Moving to `BIGINT` means copying a 300 GB table and blocking writes for hours.

## 2. Key idea

Types and keys decide how data sits on disk; changing them rewrites every row and every index. Each column is a promise about its domain, maximum growth and comparison rules. Promise tightly from the start (`NOT NULL`, `CHECK`, wide-enough types): loosening is cheaper than tightening.

| Wrong choice | Symptom | Root cause |
| --- | --- | --- |
| `id INT` | INSERTs fail at 2,147,483,647 | signed `INT` is only 4 bytes |
| Money as `FLOAT`/`DOUBLE` | reconciliation off by a few cents | 0.1 + 0.2 ≠ 0.3 in binary |
| Charset `utf8` | emoji fail with `Incorrect string value` | MySQL's `utf8` is `utf8mb3`, 3 bytes per character |
| UUID v4 primary key | INSERTs slow down, indexes bloat | writes land randomly in the B+tree |
| Nullable columns | `<>`, `NOT IN` lose rows | comparing with NULL gives UNKNOWN |

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `BIGINT` ids | the table may grow, or you're unsure | small lookup tables |
| `DECIMAL(p, s)` | money, quantities that must be exact | measurements that tolerate error |
| Surrogate PK + `UNIQUE` natural key | most business tables | N–M junction tables (composite PK) |
| UUID v7 stored as `BINARY(16)` | ids generated in many places, or exposed in URLs | one database, internal ids |
| Nullable | "unknown" really differs from "none" | there's a sensible default: `NOT NULL DEFAULT` |

## 3. In SQL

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
  created_at timestamptz   NOT NULL DEFAULT now()
);
```

Other languages: JPA `@GeneratedValue(strategy = IDENTITY)` disables batch inserts, so prefer `SEQUENCE` on PostgreSQL; Node's `pg` returns `numeric` as strings.

::::deep[ALTER on big tables and expand/contract]
- MySQL 8.4 runs `ALTER` with three algorithms: **INSTANT** (metadata only, e.g. adding a column), **INPLACE** (rebuilds indexes, allows concurrent writes), **COPY** (copies the table, blocks writes; e.g. changing a column type). Write `ALGORITHM=INSTANT` so MySQL errors instead of silently copying.
- Every `ALTER`, even INSTANT, needs an exclusive **metadata lock** for a moment. A long open transaction on the table makes the `ALTER` wait, and every later statement queues behind it.
- Very large tables: gh-ost or pt-online-schema-change build a shadow table and swap names.
- **Expand/contract** for renames: add the new column, write both, backfill in batches, read the new one, drop the old one last. Never in a single deploy.
- PostgreSQL: create indexes on big tables with `CREATE INDEX CONCURRENTLY`.
::::

## 4. Working with AI

**Hand to AI:** draft Flyway migrations, sample data with edge cases (NULLs, emoji, fractional amounts), looking up `ALTER` algorithms by version (then check the docs).

**Check yourself in AI-written code:**

- [ ] Ids of tables that may grow are `BIGINT`, including every foreign key pointing at them.
- [ ] Money is `DECIMAL`/`numeric`; the charset is `utf8mb4`.
- [ ] Every nullable column has a reason; queries on it don't use `<>`/`NOT IN` forgetting NULL.
- [ ] `ALTER`s on big tables state `ALGORITHM` and set a short `lock_wait_timeout`.
- [ ] Renames and drops follow expand/contract, not the same deploy as the new code.

## 5. Exercises

### Exercise 1: Review "customers who haven't verified their email"

The `email_verified TINYINT NULL` column was added two years ago; 18,000 old accounts are NULL. The AI wrote the query below and says "simple, works". The reminder email reaches 2,400 people instead of 20,400. Find the bug, give proof data, fix it.

```sql
SELECT id, email FROM account WHERE email_verified <> 1;
```

::::deep[Solution 1]
- `NULL <> 1` is UNKNOWN, and `WHERE` keeps only TRUE rows: 18,000 rows drop out.
- Data: three rows with `email_verified` 1, 0, NULL. Expected 2 rows; actual 1.
- Fix the query: `WHERE email_verified = 0 OR email_verified IS NULL`; MySQL shorthand `WHERE NOT (email_verified <=> 1)`, PostgreSQL `IS DISTINCT FROM 1`.
- Fix the root: NULL here means "not verified". Backfill to 0 in batches and make the column `NOT NULL DEFAULT 0`.
::::

### Exercise 2: Read an incident

At 14:02 someone runs `ALTER TABLE orders ADD COLUMN note VARCHAR(255) NULL, ALGORITHM=INSTANT;`. By 14:06, API p99 goes from 80 ms to 30 seconds and the connection pool is exhausted. `SHOW PROCESSLIST`: the `ALTER` is in `Waiting for table metadata lock`, with 212 statements waiting behind it. `innodb_trx` shows a transaction open since 13:24, sleeping. Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 2]
- **Diagnosis:** INSTANT still needs an exclusive metadata lock. The 13:24 transaction holds a shared MDL on `orders`, the `ALTER` waits, and every new statement queues behind the `ALTER`.
- **15 minutes:** `KILL` the `ALTER` so the queue drains; find the 13:24 session via `trx_mysql_thread_id` and `KILL` it if abandoned. Rerun with `SET SESSION lock_wait_timeout = 5;`.
- **Root fix:** find what opens long transactions (report jobs, `@Transactional` methods making HTTP calls). The migration pipeline checks `innodb_trx` first and sets a short `lock_wait_timeout` by default.
::::

## Summary

- Money `DECIMAL`, ids `BIGINT`, strings `utf8mb4`, instants in UTC.
- InnoDB PKs short and increasing; UUIDs means v7.
- NULL means "unknown": `<>` and `NOT IN` drop NULL rows.
- Every `ALTER` needs a metadata lock; set a short `lock_wait_timeout`.
- Schema changes during rolling deploys: expand/contract through migrations.

Further reading: [ERDs, JOIN, GROUP BY](/en/posts/database-erd-join-group-by).

## Useful phrases for interviews

- "I'd enforce that rule in the database with a unique constraint, not just in application code."
- "Without an ORDER BY, the result order isn't guaranteed, so pagination wouldn't be deterministic."
- "I keep money in DECIMAL and timestamps in UTC to avoid rounding and time-zone bugs."
- "NULL means unknown, so I compare with IS NULL and I'm careful with NOT IN and with averages over nullable columns."
- "I'd use a surrogate primary key and put a unique constraint on the natural key, like the email."
- "I always set the charset to utf8mb4, because MySQL's utf8 can't store emoji."
- "Before touching a big table in production, I check whether the ALTER can run INSTANT or INPLACE."
- "For a breaking change I'd use expand and contract: add the column, dual-write, backfill, switch reads, then drop the old one."
