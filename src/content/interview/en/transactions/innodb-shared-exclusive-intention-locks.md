---
title: "What lock types does InnoDB have — shared, exclusive, intention? Does a plain SELECT lock anything?"
level: junior
access: free
order: 50
tags: [innodb, locking, mysql]
posts: [innodb-lock-va-data-locks]
related: [innodb-gap-lock-next-key-lock, database-deadlock-prevention]
---

## Short answer

A shared lock (S) lets many transactions read and blocks writers; an exclusive lock (X) blocks others' S and X. `SELECT ... FOR SHARE` takes S; `SELECT ... FOR UPDATE`/`UPDATE`/`DELETE` take X on index records. A plain SELECT locks nothing: it reads a snapshot via MVCC (except under SERIALIZABLE). Intention locks (IS/IX) are table-level locks that announce "some rows in this table are locked", so a table lock doesn't have to scan every row.

## Deep dive

| | S | X |
|---|---|---|
| S | Compatible | Conflict |
| X | Conflict | Conflict |

InnoDB locks index records, not abstract "rows". Hence:

- `UPDATE ... WHERE id = ?` by primary key is the cheapest lock: it goes straight to one record in the clustered index, locks exactly that record, no gap lock (a unique equality search).
- An UPDATE via a secondary index locks the secondary index record and the matching clustered index record.
- An UPDATE on a non-indexed column scans the clustered index and locks every record it scans — almost a table lock.

Intention locks: before locking rows, a transaction takes IS/IX on the table. IS/IX don't conflict with each other, only with table-level S/X (e.g. `LOCK TABLES ... WRITE`), so `LOCK TABLES` instantly knows whether anyone holds row locks.

When does InnoDB lock a whole table? `LOCK TABLES`, some DDL (metadata locks, separate from InnoDB locks), or indirectly when an UPDATE can't use an index. InnoDB has no lock escalation like SQL Server (merging many row locks into a table lock); row locks are stored as per-page bitmaps, so they're cheap in memory.

## Tips & follow-ups

- Follow-up: where do you inspect locks? `performance_schema.data_locks` and `data_lock_waits` (MySQL 8).
- Senior angle: a DDL metadata lock can block a whole table when a long transaction has it open.
- **Common misconception:** a plain SELECT takes a shared lock, like in purely lock-based databases. In InnoDB it neither waits for nor blocks anyone.
