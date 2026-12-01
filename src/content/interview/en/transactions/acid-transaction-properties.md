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
---

## Short answer

**ACID** is four properties of a transaction: **Atomicity** (all or nothing), **Consistency** (valid state to valid state), **Isolation** (concurrent transactions don't see each other's half-done state), **Durability** (once committed, never lost). Atomicity relies on the **undo log**, durability on the **write-ahead log**.

```mermaid
flowchart TD
  U["UPDATE in a transaction"] --> L["Undo: old value<br/>InnoDB"]
  U --> R["Redo/WAL: new change"]
  R -->|"COMMIT: fsync log"| D["Durable<br/>dirty pages written later"]
  L -->|"ROLLBACK or crash"| A["Undo uncommitted changes"]
```

**3 points to say:**

1. **A**: all or nothing; **C**: constraints hold; **I**: no half-done state visible; **D**: committed means durable.
2. **Durability via WAL**: the log hits disk before the data, so commit only needs a sequential `fsync` of the log; after a crash, **replay redo**.
3. **Atomicity** via the **undo log** (InnoDB) or marking rows aborted (PostgreSQL); **Consistency** is shared between the DB and the application.

## 1. What do the four letters mean?

- **Atomicity**: a transfer that debits A and fails before crediting B is undone entirely.
- **Consistency**: every constraint (FK, unique, check) and business invariant holds.
- **Isolation**: how much depends on the isolation level.
- **Durability**: once commit returns OK, the data is safe on disk.

## 2. How does the write-ahead log work?

Before a modified data page is written to its file, **the log record describing the change must be on disk**. A commit only needs to `fsync` the log (sequential, fast) instead of randomly writing many pages. Dirty pages are written later, at checkpoints.

## 3. How does the redo log differ from the undo log?

| Criterion | Redo log / WAL | Undo log (InnoDB) |
|---|---|---|
| Records | The "after" change | The "before" value |
| Used for | Replay after a crash (durability) | Rollback (atomicity), old versions for MVCC |
| Lifetime | Reused after a checkpoint | Purged when no transaction needs it |

## 4. How does crash recovery work?

1. Replay the **redo** to get every committed change.
2. Use the **undo** to cancel uncommitted transactions.

PostgreSQL has no undo log: old versions live in the table itself, and an uncommitted transaction is simply marked aborted.

## Follow-up questions

- **What does `innodb_flush_log_at_trx_commit=2` or `synchronous_commit=off` trade?** Faster, but you can lose about 1 second of transactions if the OS or machine crashes.
- **Durability in distributed systems?** It also depends on replication: failing over to an async replica can lose committed transactions.
- **Who enforces "balance never negative"?** The application, inside the transaction; or a `CHECK` constraint if it can be expressed.
- **Trap:** "The C in ACID is the C in CAP." CAP's C is linearizability across nodes, something else entirely.

::::deep[One money transfer walking through all four letters]
A has 500, B has 200; A sends 100 to B.

```sql
BEGIN;
UPDATE account SET balance = balance - 100 WHERE id = 'A';  -- 400
UPDATE account SET balance = balance + 100 WHERE id = 'B';  -- 300
COMMIT;
```

- **A**: if the second statement fails (connection lost), the first is undone too; A doesn't lose 100 for nothing.
- **C**: A + B is 700 before and after; `CHECK (balance >= 0)` rejects a transfer that overdraws.
- **I**: at the same moment C sends 50 to B; the two transactions don't overwrite each other, and B ends at 350, not 300 or 250. The exact protection depends on the isolation level and how you write it (`balance = balance + 100` is safer than read-then-overwrite).
- **D**: once "transfer succeeded" is reported, a crash right after still shows 400 and 300 on restart.
::::
