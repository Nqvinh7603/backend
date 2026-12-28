---
title: "A service occasionally slows the whole database for minutes, then recovers. How do you investigate and set timeouts?"
level: senior
access: max
order: 460
subtopic: spring-transactional
tier: extended
tags: [incident, timeout, long-transaction, batch]
posts: [transaction-gay-hai-va-cach-tim]
related: [long-transaction-harm-idle-in-transaction, mvcc-read-view-innodb-postgresql, innodb-gap-lock-next-key-lock]
quiz:
  question: "A job updating 5 million rows has run for 20 minutes and holds locks. You kill it on InnoDB. When are the locks released?"
  options:
    - "Immediately, since kill cancels the transaction instantly"
    - "After `innodb_lock_wait_timeout`, 50 seconds by default"
    - "When the job is restarted and finishes its commit"
    - "After the undo rollback finishes, which can take about as long as it ran"
  answer: 3
  why: "InnoDB must undo each change from the undo log and keeps its locks throughout the rollback, often taking about as long as the job had run. The durable fix is batching 1,000–5,000 rows and committing each batch."
  wrong:
    - "Kill only starts the rollback. InnoDB must undo every changed row and holds the locks until that ends."
    - "That is how long other transactions wait for a lock before failing, not when the killed job releases its locks."
    - "The locks belong to the transaction rolling back and release when it finishes; restarting the job is not what frees them."
---

## Short answer

First suspect one large transaction holding locks, such as a job changing millions of rows. When it finishes, the slowdown ends. Find that job and split it up.

```mermaid
flowchart TD
  S["DB slow for minutes<br/>then recovers"] --> N["Suspect a large or long transaction"]
  N --> L["Check lock waits,<br/>oldest transaction, lag"]
  L --> J["Match job schedule,<br/>cron, deploys"]
  J --> F["Batch with commits,<br/>timeouts at every layer"]
```

**3 points to say:**

1. Find the oldest transaction.
2. Killing it means waiting for rollback.
3. Batch the work, timeouts at every layer.

## 1. Find the oldest transaction while the database is slow

The session list is usually full of statements waiting for locks. Most of them are only queuing, so trace back to the session that blocks them:

- MySQL: `information_schema.innodb_trx` shows when each transaction started, `performance_schema.data_lock_waits` shows who waits for whom.
- PostgreSQL: `pg_stat_activity` (the `xact_start` column) and `pg_blocking_pids()`.

If the incident is over, compare the slow period with cron jobs, deploys and end-of-day reports.

## 2. Killing the job on InnoDB still means waiting for rollback

After 20 minutes of work, InnoDB must undo each change from the undo log. That can take about as long as the job has run, and the locks are held until it ends. To keep it from happening again, work in batches:

```sql
UPDATE orders SET archived = true
WHERE id BETWEEN ? AND ?;   -- 1,000–5,000 rows per batch, commit each
```

Each batch holds its locks only briefly, and a job that stops halfway resumes from the unfinished batch.

## 3. Timeouts for the pool, transaction, statement and lock

| Layer | Example |
|---|---|
| Pool | HikariCP `connectionTimeout` |
| Transaction | `@Transactional(timeout = 5)` |
| Statement | `statement_timeout` (PG) |
| Lock | `lock_timeout`, `innodb_lock_wait_timeout` |

Make inner layers shorter than outer ones. If the lock wait expires before the transaction does, the log names the real cause.

## Follow-up questions

- **What does `connectionTimeout` limit?** The wait for a connection from the pool; it doesn't limit the SQL.
- **Where should heavy reports run?** On a replica or a separate data store.
- **Trap:** Killing it without checking how many rows the transaction has changed. If the job was nearly done, the rollback may make the incident longer.
