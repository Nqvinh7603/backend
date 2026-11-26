---
title: "Which anomalies does each isolation level prevent: dirty, non-repeatable and phantom reads?"
level: junior
access: free
order: 20
tags: [isolation, anomalies, mysql, postgresql]
posts: [transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [acid-transaction-properties, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
---

## Short answer

Dirty read: reading another transaction's uncommitted data. Non-repeatable read: re-reading the same row returns a different value because another transaction modified and committed it. Phantom read: re-running the same predicate returns extra/missing rows. The four SQL-standard levels: READ UNCOMMITTED, READ COMMITTED (no dirty reads), REPEATABLE READ (also no non-repeatable reads), SERIALIZABLE (no anomalies). Defaults: PostgreSQL uses READ COMMITTED, MySQL InnoDB uses REPEATABLE READ.

## Deep dive

| Level | Dirty | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | Possible | Possible | Possible |
| READ COMMITTED | No | Possible | Possible |
| REPEATABLE READ | No | No | Standard allows it; InnoDB and PG prevent it for snapshot reads |
| SERIALIZABLE | No | No | No |

Reality differs from the standard:

- PostgreSQL accepts READ UNCOMMITTED but behaves as READ COMMITTED; dirty reads never happen thanks to MVCC.
- MySQL READ UNCOMMITTED really does allow dirty reads.
- PG's REPEATABLE READ is snapshot isolation, no phantoms; InnoDB uses a snapshot for plain SELECTs and next-key locks for locking reads.
- The standard table ignores lost updates and write skew, the two bugs you'll meet most in business code.

Scope of `SET TRANSACTION ISOLATION LEVEL`: only the next transaction in the session (MySQL) or the current one (PG, before its first query). `SET SESSION ...` applies to the whole session — dangerous with connection pools, since the connection returns to the pool still carrying the setting. Spring's `@Transactional(isolation = ...)` sets and restores it; `Isolation.DEFAULT` means the database default.

## Tips & follow-ups

- Follow-up: why do many systems run MySQL at READ COMMITTED? Fewer gap locks, fewer deadlocks.
- Senior angle: pick isolation per business operation and combine it with explicit locks rather than pushing the whole system to SERIALIZABLE.
- **Common misconception:** REPEATABLE READ is safe against every race condition. Lost updates and write skew can still happen, depending on the database.
