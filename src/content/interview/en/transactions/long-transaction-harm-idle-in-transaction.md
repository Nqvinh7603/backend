---
title: "Why are long transactions harmful? How do \"idle in transaction\" and autocommit relate?"
level: mid
access: pro
order: 420
subtopic: spring-transactional
tags: [long-transaction, autocommit, connection-pool]
posts: [transaction-gay-hai-va-cach-tim, transaction-ben-trong-mvcc-undo-log, orm-va-jpa]
related: [mvcc-read-view-innodb-postgresql, long-transaction-incident-timeouts, transactional-propagation-requires-new-nested]
quiz:
  question: "A pool of 10 connections; each transaction holds its connection for 1 second because it makes an HTTP call inside. Roughly how many requests/s can the service handle?"
  options:
    - "About 1,000, since the DB runs the SQL in a few ms"
    - "About 10, since each connection is held for the full second"
    - "About 100, if you switch to virtual threads"
    - "Unlimited; the connection is idle while waiting on HTTP"
  answer: 1
  why: "Throughput ≈ connections / hold time = 10 / 1 s. During the HTTP call the transaction still holds the connection, so fast SQL or virtual threads do not help; move the I/O outside the transaction."
---

## Short answer

A long transaction does three kinds of harm: it **holds locks**, **holds a connection** and drains the pool, and **pins an old MVCC snapshot** so undo or dead tuples can't be cleaned up. **"Idle in transaction"** is a session that ran `BEGIN` but is executing nothing, usually because the app forgot to commit or went off to do other work.

```mermaid
flowchart TD
  L["Long transaction<br/>or idle in transaction"] --> K["Holds row locks<br/>others wait"]
  L --> C["Holds a connection<br/>pool drains"]
  L --> S["Pins MVCC snapshot<br/>undo, dead tuples grow"]
```

**3 points to say:**

1. Three harms: **locks**, **connections** (a pool of 10 with each transaction held 1 second serves only ~10 requests/second), **snapshots**; a **SELECT-only transaction still pins a snapshot**.
2. **Idle in transaction**: autocommit off (as with `@Transactional`), `BEGIN` issued, nothing running, never finished; find it via `pg_stat_activity` or `innodb_trx`.
3. Transactions **wrap only SQL**, do external I/O before or after; set **`idle_in_transaction_session_timeout`**, alert on transactions over N seconds, turn off OSIV.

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

## Follow-up questions

- **Are replicas affected?** Yes: a long query on a PostgreSQL replica with `hot_standby_feedback` also blocks VACUUM on the primary.
- **Catching connections held too long?** HikariCP `leakDetectionThreshold`, along with watching `maxLifetime`.
- **External API calls inside `@Transactional`?** Move them out: call first, or write to an outbox and call after commit.
- **Trap:** "Read-only transactions are harmless." They still pin a snapshot and hold a connection.
