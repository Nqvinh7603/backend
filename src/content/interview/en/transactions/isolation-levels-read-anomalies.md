---
title: "Which anomalies does each isolation level prevent: dirty, non-repeatable and phantom reads?"
level: junior
access: free
order: 120
subtopic: acid-isolation
tags: [isolation, anomalies, mysql, postgresql]
posts: [transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [acid-transaction-properties, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
quiz:
  question: "Inside one transaction you count `WHERE status = 'NEW'` twice and get 5, then 6, because someone just committed a new row. What is this anomaly?"
  options:
    - "Phantom read"
    - "Dirty read"
    - "Non-repeatable read"
    - "Lost update"
  answer: 0
  why: "A phantom is when the same condition returns a different set of rows because a new row was committed. A non-repeatable read is the same row changing value; a dirty read is reading uncommitted data."
---

## Short answer

The isolation level decides **how much of other transactions' changes** a transaction can see: the higher the level, the more read anomalies it blocks, at the cost of concurrency. Defaults: **PostgreSQL is READ COMMITTED**, **MySQL InnoDB is REPEATABLE READ**.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED<br/>dirty reads happen"] -->|"blocks dirty reads"| RC["READ COMMITTED<br/>PostgreSQL default"]
  RC -->|"blocks non-repeatable"| RR["REPEATABLE READ<br/>InnoDB default"]
  RR -->|"blocks every anomaly"| S["SERIALIZABLE"]
```

**3 points to say:**

1. **Dirty**: reading uncommitted data; **non-repeatable**: the same row changes value; **phantom**: the same condition returns a different set of rows.
2. Reality differs from the standard: PostgreSQL READ UNCOMMITTED behaves as READ COMMITTED; RR in PG and InnoDB has **no phantoms** for snapshot reads.
3. Set isolation **per transaction** (`@Transactional(isolation = ...)`), never `SET SESSION` with a connection pool.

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

## Follow-up questions

- **Why do many systems run MySQL at READ COMMITTED?** Fewer gap locks, so fewer deadlocks.
- **Should you raise the whole system to SERIALIZABLE?** No. Choose per business flow and add explicit locks where needed.
- **What is the standard table missing?** Lost update and write skew, the two most common business bugs, are not in it.
- **Trap:** "REPEATABLE READ is safe against every race condition." Lost update and write skew can still happen, depending on the database.
