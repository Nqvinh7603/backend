---
title: "Evolving a schema: JSON columns, online DDL, data types and views"
description: "Adding a column takes 3 ms in rehearsal, and in production the API is down for 10 minutes. Why that happens, the one setting that prevents it, and the decisions that come with changing a live schema: real column or JSON, types for money and time, and which views slow you down."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [json-column, online-ddl, data-types, database-view, materialized-view]
---

> **Data modeling** series: [1. The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template) · **2. JSON columns, online DDL, data types and views** · [3. Case studies: translations, ordering, calendars and reports](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

:::summary
Adding a column is nearly instant now, but the `ALTER` still needs the whole table to itself for a moment, and while it waits, every query that arrives later waits behind it. Give every migration a `lock_timeout` of a few seconds and retry. Make a real column out of anything you filter, join or constrain; keep what is only displayed and rarely filled in as JSON.
:::

::::sheet
### Add columns by migration instead of spare columns c1..c6
People used to create spare columns because old MySQL copied the whole table to add one. Adding a column now takes a few milliseconds.

| Operation (1 million rows) | Time |
| --- | --- |
| MySQL 8 `ADD COLUMN`, `INSTANT` | ~3 ms |
| MySQL `ADD COLUMN`, `COPY` (old way) | 3.56 s |
| PostgreSQL 11+ column with constant default | 1–3 ms |

### Choosing a real column or a JSON column
Make a real column out of anything you filter, JOIN, sort or constrain. Attributes that few rows have and that are only displayed go into JSON.

```sql
-- MySQL 8: generated column + regular index
ALTER TABLE app_user
  ADD COLUMN referral_code VARCHAR(20)
  GENERATED ALWAYS AS
    (data->>'$.referral_code') VIRTUAL,
  ADD INDEX idx_referral (referral_code);
-- PostgreSQL: expression index or GIN
CREATE INDEX ON app_user ((data->>'referral_code'));
```

### Online ALTER TABLE still waits for a table lock
An online ALTER still needs an exclusive lock on the table for a moment, which MySQL calls a **metadata lock**. A long transaction reading the table makes the ALTER and every new query wait.

```mermaid
flowchart TD
  T["10-minute report reading the table"] --> A["ALTER waits for metadata lock"]
  A --> Q["New queries queue behind the ALTER"]
  Q --> X["The whole table freezes"]
  A -.->|prevent| L["lock_timeout 3 s, retry"]
```

### Data types for money, time and ids
Pick the smallest, simplest type that is enough.
- Money uses `DECIMAL` or an integer in the smallest unit
- MySQL's `TIMESTAMP` follows `time_zone` and ends in 2038
- `INT(1)` and `INT(11)` differ only in display width
- Tables that may grow large need `BIGINT` ids from the start

### Views and materialized views
A **view** stores only the query. It's slow when the database has to compute most of the view before filtering.

- Joining a view with `GROUP BY` takes 65 ms, written directly 0.05 ms
- PostgreSQL views run with the owner's rights by default
- `security_invoker` makes a view check the caller's rights
- A **materialized view** reads fast but may be stale

### Remember
- Don't create spare columns `c1..c6`.
- Use real columns to filter and JOIN, JSON for display only.
- Migrations set a short `lock_timeout` and retry.
- Never store money as `FLOAT`/`DOUBLE`.
### Interview points
- Why not store money as FLOAT? → Binary fractions can't represent 0.1 exactly.
- Why can an online ALTER still freeze the API? → It waits for a lock behind a long transaction, and other queries wait behind it.
- Does a view store data? → No, it stores only the query.
### Common mistakes
- Joining a view with `GROUP BY` without knowing why it's slow.
- Thinking MySQL's `DATETIME` follows the time zone, when it is `TIMESTAMP` that does.
- Granting access through a view and forgetting that it runs with the owner's rights.
::::

This is the timeline of an incident caused by adding a column in production:

```text
13:58  a report job starts reading the orders table
14:00  Flyway runs: ALTER TABLE orders ADD COLUMN note text
14:00  the API starts returning 503
14:10  the report finishes, the API comes back
```

That `ALTER` had been rehearsed and took 3 ms. It spent those ten minutes waiting for a lock on `orders`.

## ALTER TABLE waiting for a lock blocks every later query

**Give every migration a `lock_timeout` of a few seconds, because while an `ALTER` waits for its lock, every later query waits too.**

1. The report is in the middle of reading `orders`.
2. The `ALTER` only edits the table's description (its metadata), but needs one moment when nobody is using the table, so it waits.
3. Locks are handed out in order of arrival, so later `SELECT`s queue behind the `ALTER`. A few seconds later the connection pool is empty.

While it's happening, cancel the `ALTER` with `pg_cancel_backend` and the queue moves again at once. To prevent it next time, limit the wait for the lock:

```sql
SET lock_timeout = '3s';                     -- PostgreSQL
-- SET SESSION lock_wait_timeout = 3;        -- MySQL

ALTER TABLE orders ADD COLUMN note text;     -- metadata only, a few ms

-- Doesn't block writes; can't run inside a transaction: a separate migration
CREATE INDEX CONCURRENTLY orders_note_idx ON orders (note);

-- Index one JSON field without adding a column
CREATE INDEX CONCURRENTLY app_user_referral_idx ON app_user ((data->>'referral_code'));

-- PostgreSQL 18: NOT NULL without a long lock, validated afterwards
ALTER TABLE orders ADD CONSTRAINT note_nn NOT NULL note NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT note_nn;
```

- If it can't get the lock within 3 seconds, the migration fails and you run it again later. That is still better than an API that stops responding.
- Run long reports on a replica.
- If `CREATE INDEX CONCURRENTLY` fails halfway, it leaves an `INVALID` index, which you have to drop and create again.

Rename a column or change its type in steps, because the old code still runs while you deploy: add the new column, write to both, copy old data in batches, move the reads over, then drop the old one. This is called expand/contract.

## Use real columns for filtering and JSON for display

**Make a real column out of anything you filter, join or constrain. Keep what is only displayed and rarely filled in as JSON.**

```mermaid
flowchart TD
  Q{"What is the attribute for?"} -->|"filter, JOIN, sort, constrain"| COL["Real column"]
  Q -->|"sparse, display only"| J["JSON"]
  J --> IX["Index: expression index / GIN"]
  COL --> ADD["Add column: INSTANT / metadata"]
  ADD -.->|"metadata lock"| ML["short lock_timeout + retry"]
```

A referral code is a real column, while color or capacity can live in JSON. If you occasionally filter on a JSON field, index the expression as above. When it appears in most of your `WHERE` clauses, promote it to a column.

Don't create spare columns `c1` to `c6`, because adding a column takes only a few milliseconds now.

## Use DECIMAL for money, timestamptz for time, BIGINT for ids

**Choose the right type for money, time and ids at the start, because changing a column's type means rewriting the whole table.**

| Data | Type |
| --- | --- |
| Money | `DECIMAL`, or an integer in the smallest unit. `FLOAT` can't hold 0.1 exactly |
| Time, PostgreSQL | `timestamptz` |
| Time, MySQL | `TIMESTAMP` follows the connection's time zone and only reaches 2038. `DATETIME` keeps exactly what you wrote |
| Id of a table that may grow large | `BIGINT` |

## Joining a view with GROUP BY makes a query slow

**A view is just a query with a name, so joining one with `GROUP BY` can make the database compute nearly all of it.**

Take a view that counts each author's posts, over 2 million posts, when you need three authors:

| How it is written | Time |
| --- | --- |
| Join the view, the database counts nearly every author | 65 ms |
| Count each author separately with `LATERAL` | 0.05 ms |

- A materialized view does store data. It reads fast but shows the numbers from its last refresh.
- A PostgreSQL view runs with its creator's rights, so it skips the table's row-level security unless created with `security_invoker = true`.

## Exercises

### Exercise 1: Find the bugs in a migration on 50 million rows

The AI wrote this migration for PostgreSQL 19 and an `app_user` table of 50 million rows, with the note "online, no downtime, runs in a few ms". Three things are wrong. Find them, say how you would prove it, then fix them.

```sql
ALTER TABLE app_user ADD COLUMN public_id uuid NOT NULL DEFAULT uuidv7();
ALTER TABLE app_user ADD COLUMN referral_code text GENERATED ALWAYS AS (data->>'referral_code');
CREATE INDEX app_user_referral_idx ON app_user (referral_code);
```

::::deep[Solution to Exercise 1]
The first statement rewrites the whole table. When the default is a constant, PostgreSQL only has to remember it, but `uuidv7()` gives each row a different value, so every row is written, with the table locked the whole time. A million rows take about a second; 50 million freeze the table for a minute or so. Add a nullable column, set the default for new rows, copy the old rows in batches, then add `NOT NULL ... NOT VALID` and `VALIDATE`.

The second doesn't say `STORED`, so the column is computed when it's read and isn't on disk. The third therefore fails with `indexes on virtual generated columns are not supported`. Drop that column and index the expression `((data->>'referral_code'))`. MySQL does allow an index on this kind of column.

The third also lacks `CONCURRENTLY`, so it blocks every write while the index is built. And the whole file has no `lock_timeout`.

Prove it on a copy with 1 million rows: turn on `\timing`, and compare `pg_relation_filenode('app_user')` before and after each statement. If the number changes, the table has just been rewritten.
::::

## Useful phrases for interviews

- "Spare columns made sense when adding a column locked the table; with instant DDL I'd just add a properly named column through a migration."
- "Sparse attributes go into the JSON column; anything we filter on becomes a real, typed column."
- "I index the JSON path with a generated column in MySQL, or an expression or GIN index in Postgres, since virtual generated columns there can't be indexed."
- "Even online DDL needs a brief metadata lock, so I set a short lock timeout and retry instead of letting traffic queue up."
- "Money goes into DECIMAL or integer minor units, never floating point."
- "In MySQL it's TIMESTAMP, not DATETIME, that's converted with the session time zone, and TIMESTAMP stops at 2038."
- "A view with GROUP BY that gets joined is materialized in full, so I always check the plan of queries on views."
- "In Postgres a view runs with the owner's privileges unless it's created with security_invoker."
