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
---

## Short answer

A **deadlock** is transactions **waiting for each other's locks in a cycle**. The database detects it and **rolls one side back**; the main prevention is **acquiring locks in a consistent order**, and always **retrying** the victim.

```mermaid
flowchart TD
  A["Tx A locks seat 5A"] -->|"waits for 5B"| B["Tx B locks seat 5B"]
  B -->|"waits for 5A"| A
  A --> V["DB detects the cycle<br/>rolls one back"]
  V --> R["App retries<br/>outside the transaction"]
  B -.->|"prevent"| O["Lock in id order<br/>ORDER BY id FOR UPDATE"]
```

**3 points to say:**

1. The DB detects it and **rolls one side back**: MySQL error **1213**, PostgreSQL SQLSTATE **`40P01`**; always **retry** the victim, outside the transaction.
2. Main prevention: **lock in a consistent order** (sorted by id); for money transfers lock the **lower account id first**, whatever the direction.
3. **Short transactions**, **the right indexes** so fewer rows get locked, cap waits with `lock_timeout` / `innodb_lock_wait_timeout`; investigate with `SHOW ENGINE INNODB STATUS` or the PostgreSQL log.

## 1. How does a deadlock typically happen?

Two customers both pick seats 5A and 5B, one sends `[5A, 5B]`, the other `[5B, 5A]`: each locks its first seat and waits for the second. Fix it by **sorting before locking**:

```sql
SELECT id FROM seat
WHERE flight_id = ? AND seat_no IN ('5A','5B')
ORDER BY id
FOR UPDATE;          -- everyone locks in the same order
```

## 2. What lock order for money transfers?

"Debit the source first, credit the target second" does **not** prevent deadlocks: A→B and B→A still lock in opposite orders. Lock by **account id order** (smaller first), regardless of direction.

## 3. Other measures?

- **Short transactions**, no external API calls while holding locks.
- **Right indexes** so UPDATEs don't scan and over-lock; on MySQL consider READ COMMITTED for fewer gap locks.
- **Avoid "SELECT FOR UPDATE a missing id, then INSERT"**: use `ON DUPLICATE KEY`/`ON CONFLICT`.
- **Bound the wait**: `lock_timeout` (PostgreSQL), `innodb_lock_wait_timeout` (MySQL).

## 4. Where do you investigate?

- **MySQL**: `SHOW ENGINE INNODB STATUS` (LATEST DETECTED DEADLOCK), turn on `innodb_print_all_deadlocks`.
- **PostgreSQL**: details go to the log; turn on `log_lock_waits`.

## Follow-up questions

- **Are occasional deadlocks normal?** Under high load, yes; what matters is that they're retryable and their rate is monitored.
- **Where does the retry go?** Outside the transaction, with a bounded count and jitter.
- **Deadlock vs lock wait timeout?** A deadlock is detected immediately and one side is aborted; a lock wait timeout is just waiting too long.
- **Trap:** "Deadlocks are a database bug." They result from the lock order in application code.
