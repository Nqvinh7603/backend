---
title: "What is a database deadlock, and how do you prevent and handle it?"
level: mid
access: pro
order: 230
subtopic: database-locks
tags: [deadlock, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi, optimistic-va-pessimistic-locking]
related: [innodb-gap-lock-next-key-lock, optimistic-vs-pessimistic-locking, concurrent-seat-booking-no-double-sell]
quiz:
  question: "Two money transfers run in opposite directions, A→B and B→A, each locking its source account first. What is the main way to prevent deadlock?"
  options:
    - "Raise `innodb_lock_wait_timeout` so both sides wait longer"
    - "Switch every transfer to SERIALIZABLE"
    - "Always lock the account with the smaller id first, whatever the direction"
    - "Let the database detect it; the aborted side need not retry"
  answer: 2
  why: "A deadlock is a cycle of waits; locking in a consistent order (smaller id first) makes a cycle impossible. A longer timeout only means longer waits, and the side the database rolls back still has to be retried."
  wrong:
    - "A longer timeout does not break the wait cycle. Both sides stay stuck, just for longer."
    - "SERIALIZABLE does not change the order locks are taken. It locks more, so conflicts only increase."
    - "Detection handles a deadlock after it happens; it does not prevent one. Without a retry, the rolled-back transfer is lost."
---

## Short answer

A **deadlock** is transactions **waiting for each other's locks in a circle**. The database **kills one side** on its own. Prevent it by **locking in the same order** everywhere.

```mermaid
flowchart TD
  A["Tx A locks seat 5A"] -->|"waits for 5B"| B["Tx B locks seat 5B"]
  B -->|"waits for 5A"| A
  A --> V["DB detects the cycle<br/>rolls one back"]
  V --> R["App retries<br/>outside the transaction"]
  B -.->|"prevent"| O["Lock in id order<br/>ORDER BY id FOR UPDATE"]
```


**3 points to say:**

1. The database kills one side; the app must retry.
2. Lock in a fixed order, e.g. lowest id first.
3. Short transactions, correct indexes, fewer locks.

## 1. How does a deadlock happen?

Like two cars at a narrow crossing, each waiting for the other to back up: nobody moves.

Transfers A→B and B→A at the same time: the first locks A and waits for B, the second locks B and waits for A. "Lock the source first" doesn't help.

## 2. How do you prevent it?

**Always lock by id order** (lowest first), whatever the direction:

```sql
SELECT id FROM account WHERE id IN (?, ?)
ORDER BY id FOR UPDATE;   -- everyone locks in the same order
```

## 3. What else helps?

- **Short transactions**, no external API calls while holding locks.
- **Correct indexes** so an UPDATE doesn't scan and lock extra rows.
- **Cap the wait**: `lock_timeout` (PostgreSQL), `innodb_lock_wait_timeout` (MySQL).
- **See the details**: `SHOW ENGINE INNODB STATUS` (MySQL), the PostgreSQL log.

## Follow-up questions

- **What are the deadlock error codes?** MySQL 1213, PostgreSQL `40P01`.
- **Where does the retry go?** Outside the transaction, with a limit and random delay.
- **Trap:** "A deadlock is a database bug." It comes from the lock order in application code.
