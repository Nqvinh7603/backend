---
title: "What LockModeTypes does JPA offer? Do you still need them with a high isolation level or a distributed lock?"
level: mid
access: pro
order: 340
subtopic: concurrency-control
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
---

## Short answer

JPA has two groups of locks: **optimistic** (`OPTIMISTIC`, `OPTIMISTIC_FORCE_INCREMENT`: check or bump the version) and **pessimistic** (`PESSIMISTIC_READ` = `FOR SHARE`, `PESSIMISTIC_WRITE` = `FOR UPDATE`, `PESSIMISTIC_FORCE_INCREMENT`). A higher isolation level or a distributed lock **cannot replace** them.

```mermaid
flowchart TD
  Q{"How much contention?"} -->|"low"| O["OPTIMISTIC<br/>check version at commit"]
  Q -->|"high, read then modify"| W["PESSIMISTIC_WRITE<br/>FOR UPDATE"]
  O --> F["Change aggregate child<br/>OPTIMISTIC_FORCE_INCREMENT"]
  W --> N["Every writing path<br/>must read with a lock"]
```

**3 points to say:**

1. Optimistic **checks/bumps a version**, pessimistic means **`FOR SHARE`/`FOR UPDATE`**; higher isolation doesn't replace them: **MySQL REPEATABLE READ still allows lost updates**.
2. `FOR UPDATE` **does not block plain SELECTs** (MVCC), so **every contending code path** must use a locking read.
3. A distributed lock can **expire while the process is still writing** (GC pause, partition, TTL): you need a **version or fencing token** in the DB as the last check.

## 1. How do you declare a lock on a repository?

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Account> findWithLockById(Long id);   // SELECT ... FOR UPDATE, waits at most 2s
```

## 2. When do you use each mode?

| Mode | SQL / behavior | Use when |
|---|---|---|
| `OPTIMISTIC` | Version check at commit | A decision based on data you only read |
| `OPTIMISTIC_FORCE_INCREMENT` | Bumps the version | Changing a child of an aggregate (add an `OrderLine`, bump `Order`'s version) |
| `PESSIMISTIC_READ` | `FOR SHARE` | Read and stop others from modifying |
| `PESSIMISTIC_WRITE` | `FOR UPDATE` | Read then modify, high contention |
| `PESSIMISTIC_FORCE_INCREMENT` | `FOR UPDATE` + version bump | Lock and signal optimistic readers |

## 3. Who does `PESSIMISTIC_WRITE` block?

**Not plain SELECTs**: thanks to MVCC they read a snapshot and don't wait. It only blocks others who also want a lock (`FOR UPDATE`/`FOR SHARE`), and UPDATEs or DELETEs of that row. So **every code path taking part in the contention** must use locking reads; one path that reads plainly and then overwrites breaks it.

## 4. With a distributed lock, do you still need versions?

Yes. A distributed lock (Redis/Redisson) reduces contention and wasted work, but it can be lost to **GC pauses, network partitions, an expired TTL**: two processes both believe they hold it. A **version check or fencing token** (an increasing number issued with the lock) at the DB is the final guard.

## Follow-up questions

- **What SQL does `PESSIMISTIC_READ` produce?** `FOR SHARE` on PostgreSQL; `FOR SHARE`/`LOCK IN SHARE MODE` on MySQL.
- **Locks for a job queue?** `SKIP LOCKED` (lock timeout hint `-2` in Hibernate).
- **Should you always set a lock timeout?** Yes, so requests don't hang forever under contention.
- **Trap:** "`FOR UPDATE` stops others from reading the row." Only locking reads have to wait.
