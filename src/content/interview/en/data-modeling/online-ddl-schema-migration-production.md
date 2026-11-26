---
title: "Why can an \"online\" ALTER still stall production, and how do you migrate schemas safely?"
level: senior
access: pro
order: 1210
tags: [ddl, migration, metadata-lock, zero-downtime]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, sql-view-vs-materialized-view]
---

## Short answer

Even online DDL needs an exclusive metadata lock (MySQL) or `ACCESS EXCLUSIVE` (PostgreSQL) briefly, and must wait for every long transaction touching the table. While the ALTER waits for the lock, every new query queues behind it, so the whole table freezes. Prevent it with a short `lock_timeout`/`lock_wait_timeout` plus retries, checking for long transactions before running, and splitting big changes with expand/contract.

## Deep dive

### The pile-up

1. A reporting transaction has been reading `orders` for 10 minutes (holding a shared lock).
2. `ALTER TABLE orders ...` waits for an exclusive lock.
3. Every new `SELECT`/`INSERT` queues behind the ALTER → the pool drains, API calls time out.

```sql
-- PostgreSQL
SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;           -- metadata only
CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);
-- MySQL
SET SESSION lock_wait_timeout = 3;
ALTER TABLE orders ADD COLUMN note TEXT, ALGORITHM=INSTANT;
```

### Classifying operations

- Practically instant: adding a nullable/constant-default column (`INSTANT` in MySQL 8, PG 11+), changing a default.
- Table rewrite: changing a column type, adding `NOT NULL` without a default (older versions), `VACUUM FULL`. For big tables use gh-ost/pt-online-schema-change (MySQL) or expand/contract.
- PostgreSQL: build indexes `CONCURRENTLY`; add constraints `NOT VALID`, then `VALIDATE CONSTRAINT` (a lighter lock).

### Expand/contract (renaming/retyping a column)

Add the new column → code writes both → batched backfill (watching replica lag) → code reads the new column → stop writing the old one → drop it. Each step is backward compatible, so rolling deploys and rollbacks stay safe.

## Tips & follow-ups

- Before running: check `pg_stat_activity`/`information_schema.innodb_trx` for long transactions, and `SHOW PROCESSLIST` for "Waiting for table metadata lock".
- Migration tools (Flyway/Liquibase) running at startup on many instances: rely on the tool's lock, and separate the migration step from the app deploy.
- Senior point: large DDL causes replica lag; backfills must be batched and pause when lag crosses a threshold.
- **Common misconception:** `ALGORITHM=INPLACE`/online means no locks at all.
