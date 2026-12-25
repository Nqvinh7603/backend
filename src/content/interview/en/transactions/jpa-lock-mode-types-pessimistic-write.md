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

JPA has two lock families: **optimistic** (check a version column on write) and **pessimistic** (`PESSIMISTIC_READ` = `FOR SHARE`, `PESSIMISTIC_WRITE` = `FOR UPDATE`). A high isolation level or a distributed lock **doesn't replace** them.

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
3. A distributed lock still needs a version as the final guard.

## 1. How do you declare a lock?

Like borrowing a room key: while you hold it (`PESSIMISTIC_WRITE`), anyone wanting to change the room waits.

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Account> findWithLockById(Long id);   // SELECT ... FOR UPDATE; PostgreSQL: Hibernate 7.1+ sets lock_timeout 2s, Hibernate 6 ignores it
```

## 2. Whom does `PESSIMISTIC_WRITE` block?

It **doesn't block a plain SELECT** (snapshot read through MVCC). Only others asking for a lock or updating that row wait. So **every code path** that reads-then-updates must use a locking read; one path using a plain `findById` breaks it.

## 3. With a distributed lock, do I still need a version?

Yes. A Redis lock can **expire while the process is still writing** (long GC pause, network split): both sides think they hold it. A **version or fencing token** in the database stops the late writer.

## Follow-up questions

- **Changing a child of an aggregate (adding an order line)?** `OPTIMISTIC_FORCE_INCREMENT` bumps the parent's version.
- **Always set a lock timeout?** Yes, so requests never wait forever. Not every database honours the JPA hint (Hibernate 6 on PostgreSQL ignores it): also set `lock_timeout`.
- **Trap:** "`FOR UPDATE` stops others from reading." Only locking reads have to wait.
