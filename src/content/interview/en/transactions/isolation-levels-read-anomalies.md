---
title: "Which anomalies does each isolation level prevent: dirty, non-repeatable and phantom reads?"
level: junior
access: free
order: 120
subtopic: acid-isolation
tags: [isolation, anomalies, mysql, postgresql]
posts: [transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [acid-transaction-properties, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
---

## Short answer

The isolation level decides **how much of other transactions' changes** a transaction can see. Higher levels block more read anomalies, at the cost of less concurrency. Defaults: **PostgreSQL uses READ COMMITTED**, **MySQL InnoDB uses REPEATABLE READ**.

## 1. What are the three read anomalies?

- **Dirty read**: reading data another transaction has **not committed** yet (it may roll back).
- **Non-repeatable read**: re-reading **the same row** gives a different value because another transaction changed and committed it.
- **Phantom read**: re-running **the same condition** returns more or fewer rows.

```sql
-- T1                                   -- T2
SELECT balance FROM acc WHERE id = 1;  -- 100
                                        UPDATE acc SET balance = 50 WHERE id = 1; COMMIT;
SELECT balance FROM acc WHERE id = 1;  -- 50 under READ COMMITTED (non-repeatable read)
```

## 2. Which level blocks which anomaly?

| Level | Dirty | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | Possible | Possible | Possible |
| READ COMMITTED | Blocked | Possible | Possible |
| REPEATABLE READ | Blocked | Blocked | Allowed by the standard; InnoDB and PG block it for snapshot reads |
| SERIALIZABLE | Blocked | Blocked | Blocked |

## 3. Where does practice differ from the SQL standard?

- **PostgreSQL** accepts READ UNCOMMITTED but runs it as READ COMMITTED: dirty reads never happen thanks to MVCC.
- **MySQL** READ UNCOMMITTED really allows dirty reads.
- **PG's REPEATABLE READ** is snapshot isolation, with no phantoms. **InnoDB** uses a snapshot for plain `SELECT` and next-key locks for locking reads (`FOR UPDATE`).

## 4. How do you set the isolation level safely?

- `SET TRANSACTION ISOLATION LEVEL ...`: MySQL applies it to the **next transaction**; PG applies it to the **current transaction** (call it before the first query).
- `SET SESSION ...`: applies to the whole session, **dangerous with a connection pool** because the connection goes back to the pool still carrying that setting.
- Spring `@Transactional(isolation = ...)` sets and restores it for you; `Isolation.DEFAULT` means the database default.

## Summary

- Dirty: reading uncommitted data. Non-repeatable: a row changes value. Phantom: the set of rows changes.
- READ COMMITTED blocks dirty reads; REPEATABLE READ also blocks non-repeatable reads; SERIALIZABLE blocks them all.
- Defaults: PostgreSQL READ COMMITTED, MySQL InnoDB REPEATABLE READ.
- Set isolation per transaction, not per session, when you use a pool.

## Follow-up questions

- **Why do many systems run MySQL at READ COMMITTED?** Fewer gap locks, so fewer deadlocks.
- **Should you raise the whole system to SERIALIZABLE?** No. Choose per business flow and add explicit locks where needed.
- **What is the standard table missing?** Lost update and write skew, the two most common business bugs, are not in it.
- **Trap:** "REPEATABLE READ is safe against every race condition." Lost update and write skew can still happen, depending on the database.
