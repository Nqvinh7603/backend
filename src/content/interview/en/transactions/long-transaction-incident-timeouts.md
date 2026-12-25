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

Suspect **one big transaction** first (a job changing millions of rows) holding locks; when it ends, everything "heals itself". Find the **oldest transaction**, match it to the **job schedule**, then **batch** the work and set **timeouts at every layer**.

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

## 1. Where do you look while it's happening?

Like a traffic jam: find the truck blocking the road, don't count the waiting cars.

- **MySQL**: `information_schema.innodb_trx` (old transactions), `performance_schema.data_lock_waits`.
- **PostgreSQL**: `pg_stat_activity` (`xact_start`), `pg_blocking_pids()`.

Afterwards: look for timing that matches a cron job, a deploy, an end-of-day report.

## 2. Why doesn't killing it fix things at once?

InnoDB must **undo every change** through the undo log, often as long as it already ran, and **keeps its locks** the whole time. The lasting fix is batching:

```sql
UPDATE orders SET archived = true
WHERE id BETWEEN ? AND ?;   -- 1,000–5,000 rows per batch, commit each
```

## 3. Which layers get a timeout?

| Layer | Example |
|---|---|
| Pool | HikariCP `connectionTimeout` |
| Transaction | `@Transactional(timeout = 5)` |
| Statement | `statement_timeout` (PG) |
| Lock | `lock_timeout`, `innodb_lock_wait_timeout` |

## Follow-up questions

- **Which timeout is shorter?** Inner layers shorter than outer ones, so errors are clear.
- **Where do heavy reports run?** On a replica or a separate data store.
- **Trap:** "Killing it is the fastest fix." For a big transaction, kill triggers a long rollback.
