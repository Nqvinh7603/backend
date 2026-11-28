---
title: "Evolving a schema: JSON columns, online DDL, data types and views"
description: "Why spare columns c1..c6 are obsolete, adding columns and indexes without downtime on MySQL 8.4/9.7 and PostgreSQL 18, indexing JSON fields (and why PostgreSQL 18's VIRTUAL generated columns can't be indexed), choosing string, number, money and time types, MERGE, TEMPTABLE and materialized views with their performance and security traps, real measurements, and how to review migrations an AI wrote."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [json-column, online-ddl, data-types, database-view, materialized-view]
---

> **Data modeling** series: [1. The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template) · **2. JSON columns, online DDL, data types and views** · [3. Case studies: translations, ordering, calendars and reports](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

:::summary
```mermaid
flowchart TD
  Q{"What is the attribute for?"} -->|"filter, JOIN, sort, constrain"| COL["Real column"]
  Q -->|"sparse, display only"| J["JSON"]
  J --> IX["Index: expression index / GIN"]
  COL --> ADD["Add column: INSTANT / metadata"]
  ADD -.->|"metadata lock"| ML["short lock_timeout + retry"]
```

- Spare columns `c1..c6` are an anti-pattern: adding a real column now takes a few ms on MySQL 8+ and PostgreSQL 11+.
- Filter, JOIN, sort, constrain → a real column; sparse, display-only attributes → JSON, indexable when needed.
- "Online" ALTERs still need a **metadata lock**; one long transaction freezes the whole table. Set a short `lock_timeout` and retry.
- Money: `DECIMAL` or integers, never `FLOAT`; MySQL `TIMESTAMP` shifts with `time_zone` and stops at 2038.
- Joining a view that has `GROUP BY` computes the whole view first.

**Read on if:** you're about to write a migration for a big table, are weighing a JSON column, or are reviewing AI-generated migrations.
:::

::::sheet
### Drop the spare columns c1..c6
JSON columns and spare columns were workarounds for **old MySQL** limits. Adding a real column is now almost free, so just add it through a migration.

| Operation (1 million rows) | Time |
| --- | --- |
| MySQL 8 `ADD COLUMN`, `INSTANT` | ~3 ms |
| MySQL `ADD COLUMN`, `COPY` (old way) | 3.56 s |
| PostgreSQL 11+ column with constant default | 1–3 ms |

### Real column or JSON
Attributes used to **filter, JOIN, sort or constrain** become real columns; **sparse, display-only** attributes stay in JSON. JSON fields can still be indexed when needed.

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

### Online ALTER can still stall
An "online" ALTER still needs an exclusive **metadata lock** briefly at the start and end. A **long transaction** touching the table makes the ALTER wait, and every new query queues behind it.

```mermaid
flowchart TD
  T["10-minute report reading the table"] --> A["ALTER waits for metadata lock"]
  A --> Q["New queries queue behind the ALTER"]
  Q --> X["The whole table freezes"]
  A -.->|prevent| L["lock_timeout 3 s, retry"]
```

### Choosing data types
**Smaller** is usually better, **simple** is good, avoid NULL where you can, but don't invent fake values.

- Money: `DECIMAL` or integer minor units, never `FLOAT`
- MySQL: `TIMESTAMP` follows `time_zone`, ends in 2038
- `INT(1)` = `INT(11)`: just a display width
- Ids that may grow: `BIGINT` from day one

### Views: a recipe, not a dish
A **view** stores only the query. It's fast when the database can merge it into your query, and surprisingly slow when it must **compute the whole view** first.

- Joining a view with `GROUP BY`: 65 ms vs 0.05 ms written directly
- PostgreSQL: views run with the owner's rights by default
- Check the caller's rights: `security_invoker`
- Materialized view: fast but possibly stale

### Remember
- Spare columns `c1..c6` are an anti-pattern.
- Filter, JOIN, constrain: real column; sparse: JSON.
- Migrations set a short `lock_timeout` and retry.
- Never store money as `FLOAT`/`DOUBLE`.
### Interview points
- Why not store money as FLOAT? → Binary can't represent 0.1 exactly.
- Why does an online ALTER still stall? → Waits on a metadata lock behind a long transaction.
- Does a view store data? → No, only the query.
### Common mistakes
- Joining a view with `GROUP BY` and wondering why it's slow.
- Thinking MySQL's `DATETIME` follows the time zone; it's `TIMESTAMP`.
- Granting access through a view, forgetting it runs with the owner's rights.
::::

## 1. The problem

A migration adding a nullable column to `orders` took **3 ms** in rehearsal. In production it queued behind a 10-minute report; every new `SELECT` queued behind it, and the API returned 503 for **10 minutes**. The `ALTER` wasn't wrong; it just lacked a `lock_timeout` line.

## 2. Key idea

Data outlives code. Every decision about columns, types and views is a promise to millions of existing rows and to every application version running at the same time. So schema changes on big tables follow **expand/contract**: add the new column, dual-write, backfill in batches, switch reads, and only then drop the old column.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Real column | filtering, JOINs, sorting, `NOT NULL`, `CHECK`, FKs | attributes vary by record type |
| JSON | sparse, varies by record type, display only | the field appears in every `WHERE` |
| Expression index / GIN on JSON | occasional filtering on one JSON field | it's become a main condition: promote it to a column |
| View | simplifying queries, backward compatibility after a rename | hiding a `GROUP BY` and then joining to it |
| Materialized view | reports that tolerate staleness | balances, stock levels |

### 2.1 What does an "online" ALTER lock?

Adding a nullable column now only touches metadata (MySQL `INSTANT`, PostgreSQL 11+). But the start and end of every `ALTER` still need a brief exclusive lock. If a long transaction is reading the table, the `ALTER` waits for it, and **every new query queues behind the `ALTER`**.

Two things still rewrite the whole table: `ADD COLUMN` with a volatile default (`now()` on old MySQL, `gen_random_uuid()`), and changing a column's type. Money uses `DECIMAL` or integers because `FLOAT` is base 2 and drifts by 0.01.

## 3. In SQL

Every migration: wait at most a few seconds for locks, then fail so the tool can retry.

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

From Java, Flyway or Liquibase run these. Go (golang-migrate) and Node.js (Prisma, Knex) hit exactly the same locks, because it's the database's doing.

::::deep[Data types and views: traps worth remembering]
- **Integers**: the smallest type that fits; ids that may grow should be `BIGINT` from the start. `INT(11)` is only a display width.
- **MySQL time**: `TIMESTAMP` stores UTC, converts with the session `time_zone`, and ends in 2038; `DATETIME` doesn't convert. PostgreSQL uses `timestamptz`.
- **NULL**: avoid it when a meaningful default exists, but don't invent fake values (`'1970-01-01'`, `-1`).
- **MERGE vs TEMPTABLE views** (MySQL): views with `GROUP BY`, `DISTINCT`, `LIMIT` or `UNION` are computed into a temp table first. Joining 3 authors to a post-count view over 2 million posts can aggregate almost the whole table; a `CROSS JOIN LATERAL` counts each author through an index.
- **Permissions**: PostgreSQL views run with the **view owner's** rights by default; set `security_invoker = true` (PostgreSQL 15+) so row-level security applies to the caller.
- **Generated columns** on PostgreSQL 18 are virtual by default and can't be indexed; write `STORED` (which rewrites the table) or use an expression index.
::::

## 4. Working with AI

AI writes syntactically correct migrations fast, but doesn't know how many rows your table has or who's holding a long transaction.

**Hand to AI:** drafting expand/contract migrations, batch backfill scripts, listing views with `GROUP BY` that get joined.

**Check in AI-written code:**

- [ ] Every migration sets a `lock_timeout` of about 3 seconds.
- [ ] No `ADD COLUMN` with a volatile default on large tables.
- [ ] PostgreSQL indexes use `CONCURRENTLY`, outside a transaction.
- [ ] No `FLOAT`/`DOUBLE` for money.
- [ ] Renames and type changes go through expand/contract, not one `RENAME`.

## 5. Exercises

### Exercise 1: Review an "online" migration

The AI generated a PostgreSQL 18 migration for a 50-million-row `app_user` table, calling it "online, no downtime, runs in a few ms". Find three bugs, show how to prove them, fix them.

```sql
ALTER TABLE app_user ADD COLUMN public_id uuid NOT NULL DEFAULT uuidv7();
ALTER TABLE app_user ADD COLUMN referral_code text GENERATED ALWAYS AS (data->>'referral_code');
CREATE INDEX app_user_referral_idx ON app_user (referral_code);
```

::::deep[Solution to Exercise 1]
1. `DEFAULT uuidv7()` is volatile: PostgreSQL rewrites the whole table under `ACCESS EXCLUSIVE` (1 million rows already took about a second; 50 million freezes the table for a minute or more). Fix: add a nullable column, set the default for new rows, backfill in batches, then `NOT NULL ... NOT VALID` and `VALIDATE`.
2. The generated column isn't `STORED`, so it's virtual; the following `CREATE INDEX` fails with `indexes on virtual generated columns are not supported`. Fix: drop the generated column and use an expression index `((data->>'referral_code'))`.
3. `CREATE INDEX` without `CONCURRENTLY` blocks writes for the whole build; the file also lacks `SET lock_timeout`.

Proof: run each statement on a 1-million-row copy with `\timing`, and watch `pg_locks` from another session to see the locks held.
::::

### Exercise 2: Read a post-migration 503 incident

At 14:00 Flyway runs `ALTER TABLE orders ADD COLUMN note text`. From 14:00 to 14:10 the API returns 503 and `pg_stat_activity` is full of `wait_event = relation` on `orders`. A report job started at 13:58 is `state = active`, reading `orders`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the `ALTER` needs a brief exclusive lock but waits behind the report (holding a shared lock). Every new query queues behind the `ALTER`: the whole table stalls although the statement needs only milliseconds.
- **15 minutes:** cancel the `ALTER` session (`pg_cancel_backend`); queries resume at once. Rerun the migration after the job finishes.
- **Root fix:** `SET lock_timeout = '3s'` at the top of every migration so the `ALTER` gives up instead of freezing the table, with retries; run long reports on a replica; set `statement_timeout` for report sessions.
::::

## Summary

- Real columns for what you filter, join or constrain; JSON for sparse, display-only attributes.
- Adding a column is nearly instant now; the brief locks at start and end can still freeze a table.
- Every migration sets `lock_timeout`; indexes use `CONCURRENTLY`.
- Money uses `DECIMAL` or integers.
- Joining a view with `GROUP BY` computes the whole view.

Read more: [Part 3: Case studies: translations, ordering, calendars and reports](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich).

## Useful phrases for interviews

- "Spare columns made sense when adding a column locked the table; with instant DDL I'd just add a properly named column through a migration."
- "Sparse attributes go into the JSON column; anything we filter on becomes a real, typed column."
- "I index the JSON path with a generated column in MySQL, or an expression or GIN index in Postgres, since virtual generated columns there can't be indexed."
- "Even online DDL needs a brief metadata lock, so I set a short lock timeout and retry instead of letting traffic queue up."
- "Money goes into DECIMAL or integer minor units, never floating point."
- "In MySQL it's TIMESTAMP, not DATETIME, that's converted with the session time zone, and TIMESTAMP stops at 2038."
- "A view with GROUP BY that gets joined is materialized in full, so I always check the plan of queries on views."
- "In Postgres a view runs with the owner's privileges unless it's created with security_invoker."
