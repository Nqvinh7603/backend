---
status: hidden
title: "Why can an \"online\" ALTER still stall production, and how do you migrate schemas safely?"
level: senior
access: pro
order: 250
subtopic: schema-patterns
tier: extended
tags: [ddl, migration, metadata-lock, zero-downtime]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, sql-view-vs-materialized-view, db-migration-during-rolling-deploy]
quiz:
  question: "You run `ALTER TABLE orders ADD COLUMN` (online) while a report transaction has been reading `orders` for 10 minutes. What happens?"
  options:
    - "Nothing; online DDL needs no lock, so it runs alongside as usual"
    - "The ALTER waits for the lock, and every new query on `orders` queues behind it: the table stalls"
    - "The ALTER kills the report transaction at once to take the lock"
    - "Only writes are blocked; new reads keep running normally"
  answer: 1
  why: "Online DDL still needs a brief exclusive lock, so it waits for the long transaction; while it waits, even new reads queue behind it. Guard with a short `lock_timeout` and retries."
  wrong:
    - "Online DDL still needs a brief exclusive lock, and it has to wait for the transaction reading the table to finish."
    - "The DB does not kill a running transaction to hand over a lock; the ALTER is the one that waits."
    - "The lock the ALTER is waiting for is exclusive, so new reads have to queue behind it as well."
---

## Short answer

Online DDL still needs a brief exclusive lock. If a long transaction is running, the DDL waits, and every new query queues behind it. Set a short `lock_timeout` and retry.

```mermaid
flowchart TD
  L["Long transaction<br/>reading the table"] --> A["ALTER waits for<br/>exclusive lock"]
  A --> Q["New queries<br/>queue behind ALTER"]
  Q --> D["Whole table stalls"]
  A -->|"short lock_timeout"| R["Abort, retry later"]
```

**3 points to say:**

1. Online still takes a brief lock.
2. Short `lock_timeout`, retry.
3. Big changes: expand/contract.

## 1. An `ALTER` waiting for its lock stalls `orders`

At 9:00 a report opens a transaction and reads `orders` for 10 minutes. At 9:02 a migration runs `ALTER TABLE orders ADD COLUMN`, which needs an exclusive lock and has to wait for the report. From then on every new `SELECT` and `INSERT` on `orders` queues behind the `ALTER`. The connection pool drains and the API times out, although the `ALTER` itself is very fast.

## 2. Set `lock_timeout` before running DDL

If the lock isn't granted within 3 seconds, the statement cancels itself, the queue clears and you try again later.

```sql
-- PostgreSQL
SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;
CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);  -- cannot run inside a transaction
-- MySQL
SET SESSION lock_wait_timeout = 3;
ALTER TABLE orders ADD COLUMN note TEXT, ALGORITHM=INSTANT;
```

Before you run it, look for long transactions in `pg_stat_activity` or `information_schema.innodb_trx`. If `CREATE INDEX CONCURRENTLY` fails halfway, it leaves an `INVALID` index that you must drop and create again.

## 3. Changing a column type with expand/contract

Adding a nullable column is near-instant, but changing a column's type usually rewrites the whole table. On a big table, split the change into steps that the old code can live with:

1. Add the new column and write to both.
2. Copy old data in batches.
3. Switch reads to the new column, then drop the old one.

On MySQL, gh-ost is an option. Details in [zero-downtime schema changes during rolling deploys](https://steelreed.com/en/interview/devops/db-migration-during-rolling-deploy/).

## Follow-up questions

- **How does big DDL affect replicas?** It causes lag; copy data in batches and pause when lag passes a threshold.
- **Adding an FK or `CHECK` to a big table (PostgreSQL)?** `ADD CONSTRAINT ... NOT VALID`, then `VALIDATE CONSTRAINT`: the scan of old rows doesn't block reads or writes.
- **Trap:** Seeing the word "online" and running the DDL at peak hours with no timeout. The brief locks at the start and end are enough to block the table.
