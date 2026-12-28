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

A gap lock locks the empty space between two index records. A next-key lock covers a record plus the gap just before it. Nobody can insert, so locking reads don't see phantoms.

```mermaid
flowchart TD
  Q["Index age: 10, 20, 30<br/>age BETWEEN 15 AND 25 FOR UPDATE"] --> K1["next-key (10, 20]"]
  Q --> K2["next-key (20, 30]"]
  K1 --> I1["INSERT age 12: waits"]
  K2 --> I2["INSERT age 28: waits"]
```

**3 points to say:**

1. Gap locks block `INSERT` into the gap.
2. InnoDB locks every record it scans.
3. With no index, nearly the whole table is locked.

## 1. `BETWEEN 15 AND 25` locks all the way to record 30

```sql
-- index on age holds 10, 20, 30
SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE;
-- locks (10, 20] and (20, 30]: INSERT 12 or 28 must wait
```

InnoDB walks the `age` index, reaches 20 and locks it together with the gap from 10. Only when it gets to 30 does it know the range is over, so it locks 30 and the gap from 20 as well. That's why 28 has to wait although it's outside the `WHERE`, while 5 goes straight in.

A phantom is a new row that shows up between two reads. At REPEATABLE READ a plain `SELECT` avoids it with a snapshot, and `FOR UPDATE` relies on the locks above.

## 2. Deadlock when two transactions lock the same missing id

1. A and B both run `SELECT ... FOR UPDATE` on id 100, which doesn't exist. Both get a gap lock, because gap locks don't block each other.
2. A inserts id 100 and has to wait for B's gap lock.
3. B inserts id 100 and has to wait for A's gap lock.

InnoDB detects the cycle and rolls one side back. Going straight to `INSERT ... ON DUPLICATE KEY UPDATE` avoids this situation, but the code should still retry on a deadlock error.

## 3. An `UPDATE` on an unindexed column locks the whole table

InnoDB has to scan the entire table and locks every record until commit. Even changing one row makes all other writes wait. Index the column in the `WHERE` and the locked part shrinks.

## Follow-up questions

- **Does `=` on a unique index take a gap lock?** If the row exists, only that record is locked. If it doesn't, it's still a gap lock.
- **How do you reduce gap locks?** Add the right index, or use READ COMMITTED if phantoms are acceptable.
- **Trap:** Guessing what's locked from the `WHERE` clause gives the wrong answer. Look at which index the statement scans and where the scan stops.
