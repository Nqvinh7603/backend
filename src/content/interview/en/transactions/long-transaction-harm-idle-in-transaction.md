---
title: "Why are long transactions harmful? How do \"idle in transaction\" and autocommit relate?"
level: mid
access: pro
order: 160
tags: [long-transaction, autocommit, connection-pool]
posts: [transaction-gay-hai-va-cach-tim, transaction-ben-trong-mvcc-undo-log, orm-va-jpa]
related: [mvcc-read-view-innodb-postgresql, long-transaction-incident-timeouts, transactional-propagation-requires-new-nested]
---

## Short answer

Long transactions hold locks so others wait, hold connections so the pool drains, and pin an old MVCC snapshot so undo (InnoDB) or dead tuples (PostgreSQL) can't be cleaned. Even a SELECT-only transaction does the third kind of damage. "Idle in transaction" is a session that ran `BEGIN` but isn't executing anything, usually because the app forgot to commit or is doing other work (API calls, file processing) midway. Autocommit is on by default: each statement is its own transaction; turn it off (as Spring does for JDBC) and you must guarantee a commit/rollback.

## Deep dive

Three kinds of harm:

- Locks: an UPDATE early in the transaction holds its row lock until commit; one transaction hanging for 5 minutes can block hundreds of requests.
- Connections: HikariCP defaults to 10. If each transaction holds a connection for 1 second because of an external API call, the pool serves ~10 requests/second. A small pool serves many requests because each holds a connection for a few ms (10 connections × 5 ms ≈ 2,000 requests/second).
- MVCC: InnoDB's history list length grows, undo bloats and SELECTs slow down walking long version chains; PostgreSQL autovacuum can't clean up, tables bloat, wraparound looms.

Investigating a steadily growing history list length: `SHOW ENGINE INNODB STATUS` (TRANSACTIONS section), then `information_schema.innodb_trx` ordered by `trx_started` to find the oldest transaction, joined with `processlist`/`performance_schema` for host, user and last SQL. On PostgreSQL: `pg_stat_activity` with `state = 'idle in transaction'` and an old `xact_start`.

Prevention: transactions wrap only SQL, with external I/O before or after; `idle_in_transaction_session_timeout` (PG), `wait_timeout` (MySQL); alert on transactions older than N seconds; disable OSIV.

## Tips & follow-ups

- Follow-up: are replicas affected? Yes: long queries on a PG replica with `hot_standby_feedback` also block VACUUM on the primary.
- Senior angle: use HikariCP's `maxLifetime` and `leakDetectionThreshold` to catch connections held too long.
- **Common misconception:** read-only transactions are harmless. They still pin a snapshot and hold a connection.
