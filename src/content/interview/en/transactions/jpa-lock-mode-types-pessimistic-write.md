---
title: "What LockModeTypes does JPA offer? Do you still need them with a high isolation level or a distributed lock?"
level: senior
access: pro
order: 340
subtopic: concurrency-control
tags: [jpa, lock-mode, distributed-lock]
posts: [optimistic-va-pessimistic-locking]
related: [optimistic-locking-version-column, optimistic-vs-pessimistic-locking, lost-update-write-skew-serializable]
---

## Short answer

JPA offers **`OPTIMISTIC`** (checks the version at commit even for reads), **`OPTIMISTIC_FORCE_INCREMENT`** (bumps the version even if the entity didn't change), **`PESSIMISTIC_READ`** (`FOR SHARE`), **`PESSIMISTIC_WRITE`** (`FOR UPDATE`) and **`PESSIMISTIC_FORCE_INCREMENT`** (locks and bumps the version). A high isolation level **doesn't replace** them: MySQL's REPEATABLE READ still allows lost updates. Neither does a distributed lock, because it can **expire while the process is still writing**.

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

## Summary

- Optimistic: check/bump versions; pessimistic: `FOR SHARE`/`FOR UPDATE`.
- High isolation doesn't replace explicit locking.
- `FOR UPDATE` doesn't block plain SELECTs.
- Distributed locks need versions/fencing tokens at the DB.

## Follow-up questions

- **What SQL does `PESSIMISTIC_READ` produce?** `FOR SHARE` on PostgreSQL; `FOR SHARE`/`LOCK IN SHARE MODE` on MySQL.
- **Locks for a job queue?** `SKIP LOCKED` (lock timeout hint `-2` in Hibernate).
- **Should you always set a lock timeout?** Yes, so requests don't hang forever under contention.
- **Trap:** "`FOR UPDATE` stops others from reading the row." Only locking reads have to wait.
