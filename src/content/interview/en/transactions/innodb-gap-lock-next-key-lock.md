---
title: "What are gap locks and next-key locks? How does InnoDB prevent phantoms under REPEATABLE READ?"
level: mid
access: pro
order: 220
subtopic: database-locks
tags: [innodb, gap-lock, next-key-lock, phantom]
posts: [innodb-lock-va-data-locks, transaction-isolation-locking]
related: [innodb-shared-exclusive-intention-locks, database-deadlock-prevention, isolation-levels-read-anomalies]
---

## Short answer

A **record lock** locks one index record; a **gap lock** locks **the empty range** between two records so nobody can INSERT there; a **next-key lock** is a record lock plus the gap before it. Under REPEATABLE READ, range current reads (`FOR UPDATE`, `UPDATE`, `DELETE`) put next-key locks on every scanned record, so no one can insert new rows into the range: **no phantoms**. READ COMMITTED mostly turns gap locks off.

## 1. What does one statement lock?

An index on `age` holds 10, 20, 30:

```sql
SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE;
-- next-key (10, 20] and (20, 30]
-- INSERT age = 12 → waits;  INSERT age = 28 → waits
```

Record 30 is outside the range yet still locked, because InnoDB must **scan to the first non-matching record** to know where to stop.

## 2. How do you read `data_locks`?

- **`X,GAP`**: a gap lock is held.
- **`X,GAP,INSERT_INTENTION` + `WAITING`**: an INSERT is waiting to enter that gap.

Gap locks **don't conflict with other gap locks** (two transactions can hold the same one), but they **block insert intentions**.

## 3. The classic deadlock pattern?

1. Two transactions both `SELECT ... FOR UPDATE` an id that **doesn't exist**: both get the gap lock.
2. Both INSERT: each waits for the other's gap lock.

Fix: `INSERT ... ON DUPLICATE KEY UPDATE`.

## 4. An UPDATE on an unindexed column?

Under REPEATABLE READ it scans the whole clustered index and next-key-locks **every record** plus the supremum: effectively **locking the whole table** until commit.

## Summary

- Record lock: one record; gap lock: the empty range; next-key: both.
- RR uses next-key locks to block phantoms.
- InnoDB locks what it scans, including records outside the condition.
- Without an index you nearly lock the whole table.

## Follow-up questions

- **An equality search on a unique index takes a gap lock?** No, it locks only that record.
- **Investigating a wide-locking UPDATE causing deadlocks?** `EXPLAIN` to check index use; `SHOW ENGINE INNODB STATUS` LATEST DETECTED DEADLOCK; add the right index or switch to READ COMMITTED.
- **Verifying the lock range?** Two sessions: session 1 runs an uncommitted UPDATE and checks `performance_schema.data_locks` (`LOCK_TYPE`, `LOCK_MODE`, `LOCK_DATA`); session 2 tries INSERTs at the range edges.
- **Trap:** "Locks only cover rows matching the condition." InnoDB locks what it scans, gaps included.
