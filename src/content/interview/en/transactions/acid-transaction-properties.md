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

**ACID** is four promises a transaction makes: **all or nothing**, **always valid**, **no one sees half-done work**, **committed means never lost**.

```mermaid
flowchart TD
  U["UPDATE in a transaction"] --> L["Undo: old value<br/>InnoDB"]
  U --> R["Redo/WAL: new change"]
  R -->|"COMMIT: fsync log"| D["Durable<br/>dirty pages written later"]
  L -->|"ROLLBACK or crash"| A["Undo uncommitted changes"]
```


**3 points to say:**

1. The four letters: A, C, I, D.
2. Durability comes from the **WAL**: log on disk before data.
3. All-or-nothing comes from the **undo log** (InnoDB).

## 1. What do the four letters mean?

Think of a bank transfer: money that leaves account A must arrive in account B, it never "gets lost on the way".

- **Atomicity**: debit A, then fail before crediting B, and both are undone.
- **Consistency**: constraints always hold (foreign keys, unique, `CHECK`).
- **Isolation**: other transactions don't see the half-done state.
- **Durability**: once commit says OK, the data is safe.

## 2. What if the power goes out right after commit?

The database uses a **write-ahead log (WAL)**: before changing the data files, it writes a "change journal" to disk. Commit only returns once the journal is `fsync`ed (forced to disk). After a power cut, startup **replays the journal (redo)**, so the change is still there.

## 3. Redo log vs undo log?

| | Redo log / WAL | Undo log |
|---|---|---|
| Stores | New values | Old values |
| Used for | Crash recovery | Rollback, reading old versions |

PostgreSQL has no undo log: old row versions stay in the table until `VACUUM` cleans them.

## Follow-up questions

- **Can I skip `fsync` on commit to go faster?** Yes (`synchronous_commit = off`, `innodb_flush_log_at_trx_commit = 2`), but a crash may lose up to about the last second of transactions.
- **Who keeps "balance never negative"?** The application, or `CHECK (balance >= 0)` in the database.
- **Trap:** "The C in ACID is the C in CAP." CAP's C is about nodes seeing the same data, a different thing.
