---
title: "What is ACID? How does a database guarantee atomicity and durability?"
level: junior
access: free
order: 10
tags: [acid, wal, redo-log]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, mvcc-read-view-innodb-postgresql]
---

## Short answer

ACID is four transaction properties: Atomicity (all or nothing), Consistency (moving from one valid state to another, keeping every constraint), Isolation (concurrent transactions don't see each other's half-done state, to a degree set by the isolation level), and Durability (once committed, it survives a crash). Atomicity relies on the undo log; durability relies on the write-ahead log (redo log in InnoDB, WAL in PostgreSQL).

## Deep dive

Write-ahead logging: before a modified data page is written to its file, the log record describing the change must be on disk. A commit only needs to `fsync` the log (sequential, fast) instead of randomly writing many data pages. Dirty pages are flushed later (checkpoints).

| | Redo log (InnoDB) / WAL | Undo log (InnoDB) |
|---|---|---|
| Records | Physical "after" changes | "Before" values |
| Used for | Replay after a crash (durability) | Rollback (atomicity) and rebuilding old versions for MVCC |
| Lifetime | Reused after checkpoint | Purged when no transaction needs it |

After a crash the database replays redo to recover all committed changes, then uses undo to roll back uncommitted ones. PostgreSQL has no undo log: old row versions live in the table itself, and an uncommitted transaction is simply marked aborted.

Consistency is shared work: the database enforces constraints (FK, unique, check), while business invariants (balance never negative) must be kept by the application within the transaction.

## Tips & follow-ups

- Follow-up: what do `innodb_flush_log_at_trx_commit=2` or `synchronous_commit=off` trade? Speed, at the risk of losing ~1 second of transactions on an OS/machine crash.
- Senior angle: durability in distributed setups also depends on replication (sync vs async); failing over to an async replica can lose committed transactions.
- **Common misconception:** the C in ACID is the C in CAP. CAP's C is linearizability across nodes — something else entirely.
