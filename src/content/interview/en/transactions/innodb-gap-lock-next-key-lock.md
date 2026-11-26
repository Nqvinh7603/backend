---
title: "What are gap locks and next-key locks? How does InnoDB prevent phantoms under REPEATABLE READ?"
level: mid
access: pro
order: 60
tags: [innodb, gap-lock, next-key-lock, phantom]
posts: [innodb-lock-va-data-locks, transaction-isolation-locking]
related: [innodb-shared-exclusive-intention-locks, database-deadlock-prevention, isolation-levels-read-anomalies]
---

## Short answer

A record lock locks one index record; a gap lock locks the space between two records so nobody can INSERT there; a next-key lock is a record lock plus the gap before it. Under REPEATABLE READ, range current reads (`FOR UPDATE`, `UPDATE`, `DELETE`) put next-key locks on every scanned record, so other transactions can't insert new rows into the range — no phantoms. READ COMMITTED mostly disables gap locking.

## Deep dive

Index `age` holds 10, 20, 30. `SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE` locks:

- Next-key `(10, 20]` and `(20, 30]` — including record 30, after the range — because InnoDB scans up to the first non-matching record to know where to stop.
- Result: INSERTs of `age = 12` or `age = 28` both wait.

Reading `data_locks`: `X,GAP` is a granted gap lock; `X,GAP,INSERT_INTENTION` with `WAITING` is an INSERT waiting to go into that gap. Gap locks don't conflict with each other (two transactions can both hold one), but they block insert intention. The classic deadlock: two transactions `SELECT ... FOR UPDATE` the same non-existent id (both get gap locks), then both INSERT, each waiting for the other's gap lock.

Verifying lock scope: open two sessions; in session 1 run the UPDATE in an uncommitted transaction and query `performance_schema.data_locks` for `LOCK_TYPE`, `LOCK_MODE`, `LOCK_DATA`; in session 2 try INSERTs at the range boundaries to see which ones block.

An UPDATE on a non-indexed column under REPEATABLE READ scans the whole clustered index and next-key locks every record plus the supremum — effectively locking the table until commit.

## Tips & follow-ups

- Follow-up: investigating an UPDATE that locks widely and deadlocks? `EXPLAIN` to check index use, `SHOW ENGINE INNODB STATUS` for LATEST DETECTED DEADLOCK, add the right index or move to READ COMMITTED.
- Senior angle: an equality search on a unique index locks only the record, not the gap.
- **Common misconception:** only matching rows are locked. InnoDB locks what it scans, gaps included.
