---
title: "Why are long transactions harmful? How do \"idle in transaction\" and autocommit relate?"
level: mid
access: pro
order: 420
subtopic: spring-transactional
tags: [long-transaction, autocommit, connection-pool]
posts: [transaction-gay-hai-va-cach-tim, transaction-ben-trong-mvcc-undo-log, orm-va-jpa]
related: [mvcc-read-view-innodb-postgresql, long-transaction-incident-timeouts, transactional-propagation-requires-new-nested]
---

## Short answer

Long transactions do three kinds of harm: they **hold locks** so others wait, **hold connections** so the pool drains, and **pin an old MVCC snapshot** so undo (InnoDB) or dead tuples (PostgreSQL) can't be cleaned. A SELECT-only transaction still does the third. **"Idle in transaction"** is a session that ran `BEGIN` but isn't executing anything, usually because the app forgot to commit or is doing other work in between.

## 1. What are the three harms exactly?

- **Locks**: an UPDATE at the start holds row locks until commit; 5 minutes stuck can block hundreds of requests.
- **Connections**: HikariCP defaults to 10. If each transaction holds one for 1 second because of an external API call, the pool serves **~10 requests/second**; at 5 ms it serves **~2,000 requests/second**.
- **MVCC**: InnoDB's history list length grows, undo bloats, SELECTs slow down walking long version chains; PostgreSQL autovacuum can't clean up, tables bloat, wraparound looms.

## 2. How does autocommit relate?

- **Autocommit on** (the DB default): every statement is its own transaction.
- **Autocommit off** (JDBC in Spring does this under `@Transactional`): statements stay in one transaction until commit/rollback. Forget to end it and you get **idle in transaction**.

## 3. How do you find the offending transaction?

- **MySQL**: `SHOW ENGINE INNODB STATUS` (TRANSACTIONS section); `information_schema.innodb_trx` sorted by `trx_started`, joined with `processlist`/`performance_schema` for host, user and last SQL.
- **PostgreSQL**: `pg_stat_activity` with `state = 'idle in transaction'` and an old `xact_start`.

## 4. Prevention?

- Transactions **wrap only SQL**; external I/O happens before or after.
- Timeouts: `idle_in_transaction_session_timeout` (PostgreSQL), `wait_timeout` (MySQL).
- Alert when a transaction exceeds N seconds; turn off OSIV.

## Summary

- Long transactions: hold locks, hold connections, pin snapshots.
- Read-only ones still pin snapshots.
- Idle in transaction: BEGIN, nothing running, never ended.
- Keep transactions short, set timeouts, alert.

## Follow-up questions

- **Are replicas affected?** Yes: a long query on a PostgreSQL replica with `hot_standby_feedback` also blocks VACUUM on the primary.
- **Catching connections held too long?** HikariCP `leakDetectionThreshold`, along with watching `maxLifetime`.
- **External API calls inside `@Transactional`?** Move them out: call first, or write to an outbox and call after commit.
- **Trap:** "Read-only transactions are harmless." They still pin a snapshot and hold a connection.
