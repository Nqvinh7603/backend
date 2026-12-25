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

A **shared lock (S)** lets many read but blocks writes; an **exclusive lock (X)** blocks everyone else. **A plain SELECT takes no lock**: it reads a snapshot through MVCC. An **intention lock** says "this table has locked rows".

```mermaid
flowchart TD
  T["Transaction wants a row lock"] --> I["Take IS or IX<br/>on the table"]
  I --> R["Take S or X<br/>on the index record"]
  L["LOCK TABLES ... WRITE"] -->|"sees IX, knows to wait"| I
  N["Plain SELECT"] -->|"reads MVCC snapshot"| Z["No lock at all"]
```


**3 points to say:**

1. `FOR SHARE` takes S, `FOR UPDATE` takes X.
2. A plain SELECT waits for nobody.
3. Intention locks are table-level markers.

## 1. How do S and X get along?

Like a library reading room: many can read the same book (S), but while someone is editing it (X) nobody else may touch it.

| Held \ Requested | S | X |
|---|---|---|
| S | OK | Wait |
| X | Wait | Wait |

## 2. Where are locks placed?

InnoDB locks **index records**:

- `WHERE id = ?` on the primary key: locks exactly one row, the cheapest.
- On a column without an index: scans and locks nearly the whole table.

## 3. What are intention locks for?

Before locking rows, a transaction puts **IS/IX on the table**. Anyone wanting a table lock (`LOCK TABLES`) sees at once that rows are held, **without scanning each row**. IS/IX don't block each other.

## Follow-up questions

- **Where do I see locks?** `performance_schema.data_locks` (MySQL 8).
- **Why does ALTER TABLE hang?** A metadata lock waits for a long open transaction on that table.
- **Trap:** "A plain SELECT takes a shared lock." In InnoDB it takes no lock and isn't blocked.
