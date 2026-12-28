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

A long transaction holds locks, holds a connection and pins an old snapshot. "Idle in transaction" is a session that has opened a transaction but is running no SQL right now.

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

## 1. An HTTP call inside the transaction holds the lock and connection for an extra second

```java
@Transactional
public void pay(long orderId) {
    orderRepo.markPaying(orderId);   // UPDATE, locks the row
    paymentClient.charge(orderId);   // 1 s of HTTP, transaction still open
}
```

The UPDATE takes a few milliseconds, but its row lock lasts until commit, so anyone else changing this order also waits out the HTTP call. The connection isn't back in the pool either. With 10 connections, each held for 1 second per request, the service tops out at about 10 requests per second while the database sits idle.

## 2. With autocommit off, the session goes "idle in transaction"

With autocommit on, every statement is its own transaction. On entering a `@Transactional` method, Spring turns autocommit off and the statements that follow share one transaction until commit. While `charge` waits on HTTP, PostgreSQL lists the session as `idle in transaction`; look for it in `pg_stat_activity`. On MySQL, check `information_schema.innodb_trx`.

## 3. An old snapshot blocks purge and VACUUM

The database must keep any row version that an open snapshot might still read. InnoDB can't purge that undo log, and PostgreSQL's VACUUM has to leave the dead rows in place, so tables keep growing.

## 4. Moving the HTTP call out of the transaction

Save a "paying" status and commit, make the HTTP call, then open a second transaction to record the result. The price is a job that picks up orders left stuck when the app dies between the two steps. On PostgreSQL, also set `idle_in_transaction_session_timeout` to end forgotten sessions.

## Follow-up questions

- **How do you find code that holds connections too long?** Turn on HikariCP's `leakDetectionThreshold`; the log shows a stack trace of where the connection was borrowed.
- **Calling an external API after saving?** Call it after commit, or write to an outbox if the call must not be lost.
- **Trap:** A read-only transaction that runs long still drains the pool, and under REPEATABLE READ it also keeps its old snapshot until it ends.
