---
title: "What are gap locks and next-key locks? How does InnoDB prevent phantoms under REPEATABLE READ?"
level: mid
access: pro
order: 220
subtopic: database-locks
tags: [innodb, gap-lock, next-key-lock, phantom]
posts: [innodb-lock-va-data-locks, transaction-isolation-locking]
related: [innodb-shared-exclusive-intention-locks, database-deadlock-prevention, isolation-levels-read-anomalies]
quiz:
  question: "InnoDB, REPEATABLE READ, index `age` holds 10, 20, 30. A runs `... WHERE age BETWEEN 15 AND 25 FOR UPDATE`. What happens when B inserts `age = 28`?"
  options:
    - "It inserts at once, since 28 is outside 15–25"
    - "It waits, because A holds the next-key lock (20, 30] to prevent phantoms"
    - "It waits, because `FOR UPDATE` always locks the whole table"
    - "It inserts, and A will see row 28 on its next read"
  answer: 1
  why: "InnoDB scans up to the first non-matching record (30) before stopping, so it sets next-key locks (10, 20] and (20, 30], blocking inserts into that whole range. Locking nearly the whole table only happens when no suitable index exists."
---

## Short answer

A **record lock** locks one index record, a **gap lock** locks **the gap** so nobody can INSERT into it, and a **next-key lock** = record lock + the gap before it. At REPEATABLE READ, a locking range read puts next-key locks on every record it scans, so **there are no phantoms**.

```mermaid
flowchart TD
  Q["Index age: 10, 20, 30<br/>age BETWEEN 15 AND 25 FOR UPDATE"] --> K1["next-key (10, 20]"]
  Q --> K2["next-key (20, 30]"]
  K1 --> I1["INSERT age 12: waits"]
  K2 --> I2["INSERT age 28: waits"]
```

**3 points to say:**

1. **Record lock**: one record; **gap lock**: the gap between two records; **next-key**: both, blocking INSERTs into the range.
2. RR locks every record it **scans**, even ones outside the condition (30 in the example), so **no phantoms**; READ COMMITTED mostly turns gap locks off.
3. **Without an index** it practically **locks the whole table**; two sides doing `FOR UPDATE` on a missing id and then both INSERTing is the **classic deadlock**, use `ON DUPLICATE KEY UPDATE`.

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

## Follow-up questions

- **An equality search on a unique index takes a gap lock?** No, it locks only that record.
- **Investigating a wide-locking UPDATE causing deadlocks?** `EXPLAIN` to check index use; `SHOW ENGINE INNODB STATUS` LATEST DETECTED DEADLOCK; add the right index or switch to READ COMMITTED.
- **Verifying the lock range?** Two sessions: session 1 runs an uncommitted UPDATE and checks `performance_schema.data_locks` (`LOCK_TYPE`, `LOCK_MODE`, `LOCK_DATA`); session 2 tries INSERTs at the range edges.
- **Trap:** "Locks only cover rows matching the condition." InnoDB locks what it scans, gaps included.
