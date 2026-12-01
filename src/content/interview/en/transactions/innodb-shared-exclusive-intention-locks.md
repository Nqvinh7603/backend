---
title: "What lock types does InnoDB have — shared, exclusive, intention? Does a plain SELECT lock anything?"
level: mid
access: free
order: 210
subtopic: database-locks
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
---

## Short answer

A **shared lock (S)** lets many transactions read and blocks writes; an **exclusive lock (X)** blocks every other lock. **A plain SELECT takes no lock** because it reads a snapshot via MVCC; an **intention lock** (IS/IX) is a table-level lock saying "some row in here is locked".

```mermaid
flowchart TD
  T["Transaction wants a row lock"] --> I["Take IS or IX<br/>on the table"]
  I --> R["Take S or X<br/>on the index record"]
  L["LOCK TABLES ... WRITE"] -->|"sees IX, knows to wait"| I
  N["Plain SELECT"] -->|"reads MVCC snapshot"| Z["No lock at all"]
```

**3 points to say:**

1. **S** is shareable, **X** is exclusive; **`FOR SHARE`** takes S, **`FOR UPDATE`/UPDATE/DELETE** take X on the **index record**.
2. **A plain SELECT takes no lock**: it reads a snapshot via MVCC (except at SERIALIZABLE).
3. **IS/IX** signal row locks inside so `LOCK TABLES` need not scan each row; IS/IX don't conflict with each other, only with table S/X locks.

## 1. How compatible are S and X?

| Held \ Requested | S | X |
|---|---|---|
| S | Compatible | Conflict |
| X | Conflict | Conflict |

## 2. What actually gets locked?

InnoDB locks **index records**, not abstract "rows":

- **`WHERE id = ?` on the primary key**: cheapest, locks exactly one record, no gap lock (a unique equality search).
- **Via a secondary index**: locks the secondary record and the matching clustered-index record.
- **Via an unindexed column**: scans the clustered index and locks every scanned record, nearly the whole table.

## 3. What are intention locks for?

Before locking rows, a transaction takes **IS/IX on the table**. IS/IX don't conflict with each other, only with table S/X locks (like `LOCK TABLES ... WRITE`). So `LOCK TABLES` knows at once whether anyone holds row locks, **without scanning every row**.

## 4. When does InnoDB lock a whole table?

- `LOCK TABLES`.
- Some DDL through **metadata locks** (separate from InnoDB locks).
- Indirectly, when an UPDATE can't use an index.

InnoDB has **no lock escalation** (merging many row locks into a table lock) like SQL Server; row locks are stored as per-page bitmaps, so they're very cheap in memory.

## Follow-up questions

- **Where do you see locks?** `performance_schema.data_locks` and `data_lock_waits` (MySQL 8 and later).
- **Why does a DDL hang?** Its metadata lock waits for a long transaction open on that table, and every later statement queues behind it.
- **What changes under SERIALIZABLE?** InnoDB turns plain SELECTs into `FOR SHARE` when autocommit is off.
- **Trap:** "A plain SELECT takes a shared lock." In InnoDB it waits for nobody and blocks nobody.
