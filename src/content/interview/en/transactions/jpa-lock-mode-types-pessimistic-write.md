---
title: "What LockModeTypes does JPA offer? Do you still need them with a high isolation level or a distributed lock?"
level: mid
access: pro
order: 340
subtopic: concurrency-control
tier: extended
tags: [jpa, lock-mode, distributed-lock]
posts: [optimistic-va-pessimistic-locking]
related: [optimistic-locking-version-column, optimistic-vs-pessimistic-locking, lost-update-write-skew-serializable]
quiz:
  question: "Code path A reads a balance with `PESSIMISTIC_WRITE` and updates it; path B reads with a plain `findById` and updates it. Is this safe?"
  options:
    - "Safe: `FOR UPDATE` blocks every other read of that row"
    - "Safe, because Hibernate locks every read within a transaction"
    - "No: a plain SELECT is not blocked by `FOR UPDATE`, so lost updates remain"
    - "No, because `PESSIMISTIC_WRITE` only locks inside Hibernate's memory"
  answer: 2
  why: "`FOR UPDATE` does not block MVCC snapshot reads, so path B still reads the old value and overwrites. Every contending code path must use a locking read; `PESSIMISTIC_WRITE` is a real database lock, not an in-memory one."
  wrong:
    - "`FOR UPDATE` blocks only writes and other locking reads. A plain SELECT still reads through MVCC."
    - "Hibernate locks only when a lock mode is requested. A plain `findById` issues a SELECT with no lock."
    - "Right conclusion, wrong reason: `PESSIMISTIC_WRITE` issues `SELECT ... FOR UPDATE`, a real row lock in the database."
---

## Short answer

`PESSIMISTIC_READ` is `FOR SHARE`, `PESSIMISTIC_WRITE` is `FOR UPDATE`, and `OPTIMISTIC` checks a version column. A high isolation level or a distributed lock doesn't replace them.

```mermaid
flowchart TD
  Q{"How much contention?"} -->|"low"| O["OPTIMISTIC<br/>check version at commit"]
  Q -->|"high, read then modify"| W["PESSIMISTIC_WRITE<br/>FOR UPDATE"]
  O --> F["Change aggregate child<br/>OPTIMISTIC_FORCE_INCREMENT"]
  W --> N["Every writing path<br/>must read with a lock"]
```

**3 points to say:**

1. Optimistic checks a version, pessimistic locks the row.
2. `FOR UPDATE` doesn't block a plain SELECT.
3. A distributed lock still needs a version.

## 1. `@Lock` adds `FOR UPDATE` to the SELECT

This method still finds by id, but the generated SQL also takes a lock and waits at most 2 seconds for it:

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Account> findWithLockById(Long id);   // SELECT ... FOR UPDATE; PostgreSQL: Hibernate 7.1+ sets lock_timeout 2s, Hibernate 6 ignores it
```

When conflicts are rare, choose `@Version`: nobody waits, and now and then someone redoes their change. When many requests update one row, `PESSIMISTIC_WRITE` saves you from constant retries.

## 2. A plain `findById` can still read the locked row

A plain SELECT reads an MVCC snapshot, so it doesn't wait for `FOR UPDATE`. Say the withdraw method reads with a lock while the refund method uses `findById` and then `save`. The refund reads the old balance and overwrites the row, and the withdrawal is lost. Every place that reads and then updates the same row must use a locking read.

## 3. Isolation and a Redis lock still let a late write through

An isolation level only works within one transaction. Opening a form in one request and saving it in another makes two transactions, and it takes a version to notice a change in between.

A Redis lock can expire while the process is still writing, for example during a long GC pause. Both sides then believe they hold it, and only a version or fencing token in the database stops the late writer.

## Follow-up questions

- **Which lock when adding a line to an order?** `OPTIMISTIC_FORCE_INCREMENT`, so the order's version goes up too.
- **Should you always set a lock timeout?** Yes. Hibernate 6 on PostgreSQL ignores the JPA hint, so also set `lock_timeout`.
- **Trap:** Assuming `FOR UPDATE` blocks every reader, and so locking in only one method. The other method still reads the old value and overwrites it.
