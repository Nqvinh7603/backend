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

A deadlock is when transactions wait for each other's locks in a circle, so none can continue. The main way to prevent it is to always take locks in the same order.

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

## 1. Two opposite transfers lock each other out

An sends money to Binh just as Binh sends money to An, and the code always locks the source account first. The first transaction locks An's account and waits for Binh's. The second has already locked Binh's and is waiting for An's.

The database detects the cycle, rolls one transaction back and returns a deadlock error to it. The other carries on normally.

## 2. Locking accounts in id order

"Lock the source first" gives a different order for each direction. Sorted by id, both transactions ask for the account with the smaller id first, so the later one waits at its very first lock and no cycle can form.

```sql
SELECT id FROM account WHERE id IN (?, ?)
ORDER BY id FOR UPDATE;   -- everyone locks in the same order
```

## 3. Holding fewer locks for less time

It is hard to make every statement in a system follow one order, so you still want to make collisions less likely:

- Don't call external APIs while a transaction holds locks.
- Index the `WHERE` condition, or InnoDB also locks rows it merely scans.
- Cap the wait: `lock_timeout` (PostgreSQL), `innodb_lock_wait_timeout` (MySQL).

When a deadlock still happens, look up the two SQL statements with `SHOW ENGINE INNODB STATUS` on MySQL or in the PostgreSQL log. They lead you to the code that takes locks in the wrong order.

## Follow-up questions

- **What are the deadlock error codes?** MySQL 1213, PostgreSQL `40P01`.
- **How many retries?** A few, each after an extra random delay so the two sides don't collide again.
- **Trap:** A retry inside the old transaction does nothing useful, because the database has already aborted it. Open a new transaction and run everything again from the start.
