---
title: "What are gap locks and next-key locks? How does InnoDB prevent phantoms under REPEATABLE READ?"
level: mid
access: pro
order: 220
subtopic: database-locks
tier: extended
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
  wrong:
    - "InnoDB locks the index range it scanned, not the `WHERE` range. The scan stops at 30, so the gap (20, 30) is locked and holds 28."
    - "With an index, only the scanned records and gaps are locked. Inserting `age = 5`, for example, goes straight in."
    - "The gap lock blocks exactly this insert, so that A does not see a phantom row when it reads again."
---

## Short answer

A **gap lock** locks the **empty space between two records** so nobody inserts there; a **next-key lock** = record lock + the gap before it. That's how REPEATABLE READ has **no phantoms**.

```mermaid
flowchart TD
  Q["Index age: 10, 20, 30<br/>age BETWEEN 15 AND 25 FOR UPDATE"] --> K1["next-key (10, 20]"]
  Q --> K2["next-key (20, 30]"]
  K1 --> I1["INSERT age 12: waits"]
  K2 --> I2["INSERT age 28: waits"]
```


**3 points to say:**

1. Gap locks block INSERTs into the range.
2. InnoDB locks everything it **scans**.
3. No index means nearly the whole table is locked.

## 1. What does one query lock?

Like saving a spot on a bench: you hold not only the person sitting but also the gap next to them so nobody squeezes in.

```sql
-- index on age holds 10, 20, 30
SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE;
-- locks (10, 20] and (20, 30]: INSERT 12 or 28 must wait
```

Record 30 is outside the range but still locked, because InnoDB has to scan to it before it knows to stop.

## 2. The classic gap-lock deadlock?

1. Two transactions `SELECT ... FOR UPDATE` an id that **doesn't exist**: both get a gap lock.
2. Both INSERT: each waits for the other.

Fix: use `INSERT ... ON DUPLICATE KEY UPDATE`.

## 3. UPDATE on a column without an index?

InnoDB scans the whole table and locks **every record**: effectively a **table lock** until commit.

## Follow-up questions

- **Equality on a unique index, any gap lock?** Not if the row exists, only that record; if it doesn't exist, it is still a gap lock.
- **How to reduce gap locks?** Switch to READ COMMITTED, add the right index.
- **Trap:** "Only matching rows get locked." InnoDB locks whatever it scans.
