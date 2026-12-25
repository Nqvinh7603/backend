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

"Online" DDL still needs **a brief exclusive lock**; it **waits for long transactions**, and **every new query queues behind it**: the whole table stalls. Prevent it with a **short `lock_timeout` + retry**.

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

## 1. How does the pile-up happen?

Like a lorry waiting to turn in a narrow lane: it needs only seconds, but while it waits for the car ahead, every car behind is stuck.
1. A reporting transaction reads `orders` for 10 minutes.
2. `ALTER TABLE orders ...` waits for an exclusive lock.
3. Every new `SELECT`/`INSERT` **queues behind the ALTER**: connections run out, the API times out.

## 2. How do you run it safely?

```sql
-- PostgreSQL
SET lock_timeout = '3s';
ALTER TABLE orders ADD COLUMN note text;
CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);  -- cannot run inside a transaction
-- MySQL
SET SESSION lock_wait_timeout = 3;
ALTER TABLE orders ADD COLUMN note TEXT, ALGORITHM=INSTANT;
```

- Before running, look for long transactions (`pg_stat_activity`, `information_schema.innodb_trx`).
- A failed `CREATE INDEX CONCURRENTLY` leaves an `INVALID` index: drop it and retry.
- Adding a nullable column is near-instant; **changing a column type** rewrites the whole table: use gh-ost (MySQL) or expand/contract.

## 3. What is expand/contract?

Rename or retype a column in several small steps, **each backward compatible**: add the new column, write both, copy old data in batches, switch reads to the new column, finally drop the old one. Details in [zero-downtime schema changes during rolling deploys](https://steelreed.com/en/interview/devops/db-migration-during-rolling-deploy/).

## Follow-up questions

- **Flyway when several instances start at once?** The tool has its own lock; better still, separate migration from app deploy.
- **How does big DDL affect replicas?** It causes lag; copy data in batches and pause when lag passes a threshold.
- **Adding an FK or `CHECK` to a big table (PostgreSQL)?** `ADD CONSTRAINT ... NOT VALID`, then `VALIDATE CONSTRAINT`: the scan of old rows doesn't block reads or writes.
- **Trap:** "Online means no locks at all." There are still brief locks at the start and end.
