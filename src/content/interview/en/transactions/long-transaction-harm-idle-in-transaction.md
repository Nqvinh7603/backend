---
title: "Why are long transactions harmful? How do \"idle in transaction\" and autocommit relate?"
level: mid
access: pro
order: 440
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
  wrong:
    - "Fast SQL does not help: each request still occupies a connection for a full second, and there are only 10."
    - "Virtual threads free up threads, not connections. It is still 10 connections, each held for 1 second."
    - "The connection runs no SQL but is still held by the open transaction, not back in the pool for other requests."
---

## Short answer

A long transaction **holds locks**, **holds a connection** and drains the pool, and **keeps an old snapshot** so the database can't clean up. **"Idle in transaction"** means you ran `BEGIN` and then just sat there.

```mermaid
flowchart TD
  L["Long transaction<br/>or idle in transaction"] --> K["Holds row locks<br/>others wait"]
  L --> C["Holds a connection<br/>pool drains"]
  L --> S["Pins MVCC snapshot<br/>undo, dead tuples grow"]
```


**3 points to say:**

1. Three harms: locks, connections, old snapshots.
2. A read-only transaction still does harm.
3. Wrap only the SQL; external API calls go outside.

## 1. What exactly goes wrong?

Like holding the lift door to finish a phone call: one person waits, the whole queue behind is stuck.

- **Locks**: an UPDATE early in the transaction holds its row lock until commit.
- **Connections**: pool of 10, each transaction holds one for 1 second because of an HTTP call, so you serve only **~10 requests/second**.
- **Old snapshot**: MySQL can't purge undo, PostgreSQL VACUUM can't remove dead rows, tables bloat.

## 2. Where does idle in transaction come from?

With `@Transactional`, Spring **turns off autocommit**: every statement belongs to one transaction until commit. If the code does something else midway (calls an API, waits for a user), the session sits "idle in transaction".

Find it: `pg_stat_activity` with `state = 'idle in transaction'` (PostgreSQL), `information_schema.innodb_trx` (MySQL).

## 3. How do you prevent it?

- The transaction **wraps only SQL**; external I/O happens before or after.
- Set `idle_in_transaction_session_timeout` (PostgreSQL).
- Alert when a transaction runs over N seconds.

## Follow-up questions

- **Catch connections held too long?** HikariCP `leakDetectionThreshold`.
- **Calling an external API after saving?** Call it after commit, or write to an outbox.
- **Trap:** "A read-only transaction is harmless." It still holds a connection and an old snapshot.
