---
title: "A service occasionally slows the whole database for minutes, then recovers. How do you investigate and set timeouts?"
level: senior
access: pro
order: 440
subtopic: spring-transactional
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
---

## Short answer

The first suspect is a **large or long transaction** (a job UPDATE/DELETE-ing millions of rows, a transaction holding locks and then hanging): when it commits or times out, everything "recovers by itself". Check **lock waits, the oldest transaction, replication lag** during the incident, match it against the **job schedule**, then prevent it with **layered timeouts** and **batching**.

```mermaid
flowchart TD
  S["DB slow for minutes<br/>then recovers"] --> N["Suspect a large or long transaction"]
  N --> L["Check lock waits,<br/>oldest transaction, lag"]
  L --> J["Match job schedule,<br/>cron, deploys"]
  J --> F["Batch with commits,<br/>timeouts at every layer"]
```

**3 points to say:**

1. While it happens, look at **`innodb_trx`**, `data_lock_waits` (MySQL) or **`pg_stat_activity`**, `pg_blocking_pids()` (PostgreSQL); find the **common timing** with jobs.
2. **Killing a large transaction** doesn't fix it instantly: InnoDB must **roll back via undo**, often as long as it already ran, and keeps its locks the whole time.
3. **Batch** 1,000–5,000 rows, committing each batch (replicas stop lagging too), and set **timeouts at every layer**: HTTP, pool, transaction, statement, lock, idle.

## 1. Where do you look while it's happening?

- **MySQL**: `information_schema.innodb_trx` (old transactions, `trx_rows_locked`), `performance_schema.data_lock_waits`, `SHOW PROCESSLIST`.
- **PostgreSQL**: `pg_stat_activity` (`xact_start`, `wait_event_type = 'Lock'`), `pg_blocking_pids()`, `pg_locks`.

## 2. What do you look for afterwards?

Slow query log, connection pool metrics (waiting threads), replication lag, APM traces. Find **what lines up in time**: cron jobs, deploys, end-of-day reports.

## 3. Why doesn't killing a big transaction fix it at once?

InnoDB must **roll back every change** through undo, often taking as long as or longer than it ran. Locks **stay held** during the rollback; restarting the server just repeats the rollback during recovery.

## 4. A million-row UPDATE makes replicas lag: how do you fix it?

A big transaction replicates **as one block**; the replica must apply it fully before moving on. Batch it:

```sql
UPDATE orders SET archived = true
WHERE id BETWEEN ? AND ?;        -- 1,000–5,000 rows per batch, commit each
```

Pause briefly between batches, watch lag and stop above a threshold, record the last id so you can resume.

## 5. Which layers get timeouts?

| Layer | Example |
|---|---|
| Client/HTTP | Service call timeouts, deadlines |
| Pool | HikariCP `connectionTimeout` (~1–3 s) |
| Transaction | `@Transactional(timeout = 5)` |
| Statement | `statement_timeout` (PG), `max_execution_time` (MySQL SELECT) |
| Lock | `lock_timeout`, `innodb_lock_wait_timeout` |
| Idle | `idle_in_transaction_session_timeout` |

## Follow-up questions

- **Which timeout is shorter?** Inner layers shorter than outer ones, so errors are explicit instead of the client giving up while the DB keeps working.
- **Where do heavy report jobs run?** On a replica or a separate data store, not the primary.
- **Preventing a repeat?** Alert when a transaction exceeds N seconds or history list length crosses a threshold.
- **Trap:** "Killing it is fastest." For a big transaction, killing triggers a long rollback.
