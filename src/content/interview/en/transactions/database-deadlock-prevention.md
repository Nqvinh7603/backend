---
title: "What is a database deadlock, and how do you prevent and handle it?"
level: mid
access: pro
order: 230
subtopic: database-locks
tags: [deadlock, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi, optimistic-va-pessimistic-locking]
related: [innodb-gap-lock-next-key-lock, optimistic-vs-pessimistic-locking, concurrent-seat-booking-no-double-sell]
---

## Short answer

A **deadlock** is when transactions **wait for each other's locks in a cycle**: A holds row 1 and waits for row 2, B holds row 2 and waits for row 1. The database detects it and **rolls one back** (MySQL error 1213, PostgreSQL SQLSTATE `40P01`). Main prevention: **take locks in a consistent order**, keep transactions short, have the right indexes so fewer rows are locked; and always **retry** the transaction picked as the victim.

## 1. How does a deadlock typically happen?

Two customers both pick seats 5A and 5B, one sends `[5A, 5B]`, the other `[5B, 5A]`: each locks its first seat and waits for the second. Fix it by **sorting before locking**:

```sql
SELECT id FROM seat
WHERE flight_id = ? AND seat_no IN ('5A','5B')
ORDER BY id
FOR UPDATE;          -- everyone locks in the same order
```

## 2. What lock order for money transfers?

"Debit the source first, credit the target second" does **not** prevent deadlocks: A→B and B→A still lock in opposite orders. Lock by **account id order** (smaller first), regardless of direction.

## 3. Other measures?

- **Short transactions**, no external API calls while holding locks.
- **Right indexes** so UPDATEs don't scan and over-lock; on MySQL consider READ COMMITTED for fewer gap locks.
- **Avoid "SELECT FOR UPDATE a missing id, then INSERT"**: use `ON DUPLICATE KEY`/`ON CONFLICT`.
- **Bound the wait**: `lock_timeout` (PostgreSQL), `innodb_lock_wait_timeout` (MySQL).

## 4. Where do you investigate?

- **MySQL**: `SHOW ENGINE INNODB STATUS` (LATEST DETECTED DEADLOCK), turn on `innodb_print_all_deadlocks`.
- **PostgreSQL**: details go to the log; turn on `log_lock_waits`.

## Summary

- Deadlock: a cycle of lock waits; the DB rolls one back.
- Lock in a consistent order (sort by id).
- Short transactions, right indexes.
- Retry the victim, outside the transaction.

## Follow-up questions

- **Are occasional deadlocks normal?** Under high load, yes; what matters is that they're retryable and their rate is monitored.
- **Where does the retry go?** Outside the transaction, with a bounded count and jitter.
- **Deadlock vs lock wait timeout?** A deadlock is detected immediately and one side is aborted; a lock wait timeout is just waiting too long.
- **Trap:** "Deadlocks are a database bug." They result from the lock order in application code.
