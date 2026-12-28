---
title: "What lock types does InnoDB have — shared, exclusive, intention? Does a plain SELECT lock anything?"
level: mid
access: pro
order: 210
subtopic: database-locks
tier: extended
tags: [innodb, locking, mysql]
posts: [innodb-lock-va-data-locks]
related: [innodb-gap-lock-next-key-lock, database-deadlock-prevention]
quiz:
  question: "InnoDB, REPEATABLE READ: A has run `SELECT ... FOR UPDATE` on row `id = 1` and not committed. B runs `SELECT * FROM t WHERE id = 1` (no locking). What happens to B?"
  options:
    - "B waits until A commits"
    - "B fails immediately with a lock wait timeout"
    - "B reads the value A is halfway through changing"
    - "B reads at once from its MVCC snapshot, without waiting"
  answer: 3
  why: "A plain SELECT is a snapshot read through MVCC; it takes no lock, so the X lock does not block it (except under SERIALIZABLE). It also cannot see A's uncommitted changes, so it is not a dirty read."
  wrong:
    - "A plain SELECT takes no lock, so A's X lock cannot block it. B would wait only if it read with `FOR UPDATE` or `FOR SHARE`."
    - "A lock wait timeout happens only after waiting the configured time for a lock. B requests no lock, so it has nothing to wait for."
    - "MVCC gives B the last committed version. A's uncommitted changes are invisible to B."
---

## Short answer

A shared lock (S) lets many transactions read together; an exclusive lock (X) has a single holder. A plain SELECT reads an MVCC snapshot. An intention lock tells others that the table has locked rows.

```mermaid
flowchart TD
  T["Transaction wants a row lock"] --> I["Take IS or IX<br/>on the table"]
  I --> R["Take S or X<br/>on the index record"]
  L["LOCK TABLES ... WRITE"] -->|"sees IX, knows to wait"| I
  N["Plain SELECT"] -->|"reads MVCC snapshot"| Z["No lock at all"]
```

**3 points to say:**

1. `FOR SHARE` takes S, `FOR UPDATE` takes X.
2. A plain SELECT takes no lock and doesn't wait.
3. Intention locks are table-level locks.

## 1. S locks can be shared, X locks can't

Transaction A runs `SELECT ... FOR SHARE` on row 1. B does the same and gets through at once, because two S locks are compatible. C wants to `UPDATE` row 1, which needs an X lock, so it waits for both A and B to finish. Once someone holds X, every request for S or X waits.

A plain SELECT asks for no lock, so it can still read the committed version of a row held with X. The exception is SERIALIZABLE, where InnoDB treats a plain SELECT inside a transaction as `FOR SHARE`.

## 2. InnoDB locks index records, so a missing index locks most of the table

`WHERE id = 1` on the primary key locks one record. Filter on a column with no index and InnoDB has to scan the table, and under REPEATABLE READ it locks every record it scans. An `UPDATE` that changes a single row can then block most other writes to that table.

## 3. IS and IX warn a statement that wants the whole table

Before locking a row, a transaction puts IS (about to take S) or IX (about to take X) on the table. A statement that needs the whole table sees this and knows it must wait, with no need to check each row. IS and IX don't block each other, so two transactions changing different rows still run in parallel.

## Follow-up questions

- **Where do I see the locks?** `performance_schema.data_locks` (MySQL 8 and later).
- **Why does `ALTER TABLE` hang?** It is waiting for a metadata lock that an open transaction on the table still holds.
- **Trap:** Many people say a plain SELECT takes an S lock. Believe that and read-then-update looks safe, when the row you just read was never locked.
