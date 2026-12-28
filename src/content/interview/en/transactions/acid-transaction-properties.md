---
title: "What is ACID? How does a database guarantee atomicity and durability?"
level: junior
access: free
order: 110
subtopic: acid-isolation
tags: [acid, wal, redo-log]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, mvcc-read-view-innodb-postgresql]
quiz:
  question: "Power fails right after `COMMIT` returns success, before the data pages reach disk. What happens after restart?"
  options:
    - "The change is lost, because the data is not in the table file yet"
    - "The change survives: the WAL was `fsync`ed at commit and redo is replayed on startup"
    - "Only part of it survives, depending on which pages reached disk"
    - "The database rolls it back with the undo log, since the pages were not written"
  answer: 1
  why: "Durability relies on the write-ahead log: commit returns only after the log is `fsync`ed, and dirty data pages are written later. After a crash the redo in the WAL is replayed; the undo log reverts uncommitted changes, not committed ones."
  wrong:
    - "`COMMIT` only returns once the WAL is on disk. Pages not yet written are rebuilt from the WAL on startup."
    - "Recovery replays the WAL for every page not yet written, so the transaction is restored whole, not partly."
    - "Undo is for uncommitted transactions. This one committed, so recovery redoes it rather than rolling it back."
---

## Short answer

ACID is four properties of a transaction: all or nothing, constraints hold, unfinished changes stay hidden, and committed data is never lost.

```mermaid
flowchart TD
  U["UPDATE in a transaction"] --> L["Undo: old value<br/>InnoDB"]
  U --> R["Redo/WAL: new change"]
  R -->|"COMMIT: fsync log"| D["Durable<br/>dirty pages written later"]
  L -->|"ROLLBACK or crash"| A["Undo uncommitted changes"]
```

**3 points to say:**

1. The four letters: A, C, I, D.
2. Durability comes from the WAL: log on disk before data.
3. All-or-nothing comes from the undo log (InnoDB).

## 1. The four properties in one bank transfer

Moving 200,000 from A to B takes two `UPDATE` statements: debit A, then credit B. Put them in one transaction and the database guarantees:

- Atomicity: if it fails after debiting A and before crediting B, A gets its old balance back.
- Consistency: after commit, constraints (foreign keys, unique, `CHECK`) still hold.
- Isolation: other transactions don't see A debited while B is not yet credited. How strict this is depends on the isolation level.
- Durability: once commit reports success, a server crash doesn't lose the change.

## 2. The WAL keeps the change when power fails after commit

At commit, the data pages you changed are usually still in RAM. The database only writes the write-ahead log (WAL), which describes the changes, and calls `fsync` to force it to disk. Only then does `COMMIT` return.

After a power cut, the database reads the WAL at startup and reapplies (redo) the changes that never reached the table files.

## 3. The undo log is for rollback, the redo log for recovery

The redo log (InnoDB) or WAL (PostgreSQL) records new changes so they can be reapplied after a crash. InnoDB's undo log keeps the old values for rollback, and lets other transactions read the old version while you haven't committed.

PostgreSQL has no undo log. Old row versions stay in the table until `VACUUM` cleans them up.

## Follow-up questions

- **Can you skip `fsync` on commit to go faster?** Yes (`synchronous_commit = off`, `innodb_flush_log_at_trx_commit = 2`), but a crash may lose up to about the last second of transactions.
- **Who keeps "balance never negative"?** The application, or `CHECK (balance >= 0)` in the database.
- **Trap:** Explaining ACID with the C from CAP is a wrong answer. CAP's C is about nodes seeing the same data.
