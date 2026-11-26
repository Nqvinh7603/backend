---
title: "A service occasionally slows the whole database for minutes, then recovers. How do you investigate and set timeouts?"
level: senior
access: pro
order: 170
tags: [incident, timeout, long-transaction, batch]
posts: [transaction-gay-hai-va-cach-tim]
related: [long-transaction-harm-idle-in-transaction, mvcc-read-view-innodb-postgresql, innodb-gap-lock-next-key-lock]
---

## Short answer

The first suspect is a large or long transaction: a job UPDATE/DELETE-ing millions of rows, or a transaction holding locks and then stalling; when it commits or times out, everything "recovers by itself". Check lock waits, the oldest transaction, history list/replication lag at the time of the incident, and line them up with job schedules. Prevent it with layered timeouts and by splitting bulk writes into separately committed batches.

## Deep dive

Investigating live:

- MySQL: `information_schema.innodb_trx` (old transactions, `trx_rows_locked`), `performance_schema.data_lock_waits`, `SHOW PROCESSLIST`.
- PostgreSQL: `pg_stat_activity` (`xact_start`, `wait_event_type = 'Lock'`), `pg_blocking_pids()`, `pg_locks`.
- Afterwards: slow query log, pool metrics (pending threads), replication lag, APM traces; look for time correlation (cron, deploys, end-of-day reports).

Why killing a large transaction on MySQL doesn't fix things right away: InnoDB has to roll back all its changes from undo, often taking as long as or longer than it ran; locks stay held throughout, and restarting the server just repeats the rollback during recovery.

Fixing a million-row UPDATE that lags replicas: a big transaction replicates as one block, and the replica must apply it fully before moving on. Batch 1,000–5,000 rows by primary key (`WHERE id BETWEEN ? AND ?` or keyset), commit each batch, pause briefly between batches, watch lag and back off past a threshold; record the last id so the job can resume.

Timeouts per layer:

| Layer | Example |
|---|---|
| Client/HTTP | Call timeouts, deadlines |
| Pool | HikariCP `connectionTimeout` (~1–3 s) |
| Transaction | `@Transactional(timeout = 5)` |
| Statement | `statement_timeout` (PG), `max_execution_time` (MySQL SELECT) |
| Lock | `lock_timeout`, `innodb_lock_wait_timeout` |
| Idle | `idle_in_transaction_session_timeout` |

## Tips & follow-ups

- Senior angle: make inner-layer timeouts shorter than outer ones so failures are explicit, instead of the client giving up while the database keeps working.
- Follow-up: where should heavy reporting jobs run? On a replica or a separate warehouse, not the primary.
- **Common misconception:** killing is the fastest fix. For a big transaction, killing triggers a long rollback.
