---
title: "Why can an \"online\" ALTER still stall production, and how do you migrate schemas safely?"
level: senior
access: pro
order: 250
subtopic: schema-patterns
tags: [ddl, migration, metadata-lock, zero-downtime]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, sql-view-vs-materialized-view, db-migration-during-rolling-deploy]
---

## Short answer

Even "online" DDL needs **an exclusive lock for a moment**: an exclusive metadata lock in MySQL, `ACCESS EXCLUSIVE` in PostgreSQL. It must **wait for every long transaction** touching the table, and while it waits, **every new query queues behind it**: the whole table stalls. Prevent it with **a short `lock_timeout` plus retries**, a check for long transactions first, and **expand/contract** for big changes.

## 1. How does the pile-up happen?

1. A reporting transaction reads `orders` for 10 minutes (holding a shared lock).
2. `ALTER TABLE orders ...` waits for an exclusive lock.
3. Every new `SELECT`/`INSERT` **queues behind the ALTER**: the pool drains, the API times out.

## 2. How do you run it safely?

```sql
-- PostgreSQL
SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;                 -- metadata only
CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);

-- MySQL
SET SESSION lock_wait_timeout = 3;
ALTER TABLE orders ADD COLUMN note TEXT, ALGORITHM=INSTANT;
```

Before running: `pg_stat_activity` / `information_schema.innodb_trx` for long transactions; `SHOW PROCESSLIST` for "Waiting for table metadata lock".

## 3. Which operations are light and which heavy?

| Kind | Examples | How |
|---|---|---|
| Near-instant | Add a nullable column or one with a constant default (`INSTANT` in MySQL 8, PG 11+), change a default | Run directly, with `lock_timeout` |
| Table rewrite | Change a column type, add a column with a non-constant default (e.g. `random()`), `VACUUM FULL` | gh-ost/pt-online-schema-change, or expand/contract |
| Indexes, constraints (PG) | `CREATE INDEX`, `ADD CONSTRAINT` | `CONCURRENTLY`; `NOT VALID` then `VALIDATE CONSTRAINT` |

## 4. What is expand/contract?

Rename or retype a column in small steps, **each backward compatible**: add the new column, write both, backfill in batches (watching replica lag), read the new one, and only then drop the old one. Details in [changing a schema with zero-downtime rolling deploys](/en/interview/devops/db-migration-during-rolling-deploy/).

## Summary

- Online DDL still takes a short lock; waiting for it stalls the table.
- Short `lock_timeout` + retry.
- Look for long transactions before running.
- Table rewrites: gh-ost or expand/contract.
- Backfill in batches, pause when lag is high.

## Follow-up questions

- **Flyway/Liquibase when many instances start at once?** Rely on the tool's lock, and separate the migrate step from the app deploy.
- **How does big DDL affect replicas?** It causes lag; backfills must be batched and pause when lag crosses a threshold.
- **Trap:** "`ALGORITHM=INPLACE` / online means no locks at all." There are still short locks at the start and end.
