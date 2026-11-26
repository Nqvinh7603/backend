---
title: "What LockModeTypes does JPA offer? Do you still need them with a high isolation level or a distributed lock?"
level: senior
access: pro
order: 100
tags: [jpa, lock-mode, distributed-lock]
posts: [optimistic-va-pessimistic-locking]
related: [optimistic-locking-version-column, optimistic-vs-pessimistic-locking, lost-update-write-skew-serializable]
---

## Short answer

`OPTIMISTIC` (check the version at commit even for read-only entities), `OPTIMISTIC_FORCE_INCREMENT` (bump the version even if unchanged), `PESSIMISTIC_READ` (`FOR SHARE`), `PESSIMISTIC_WRITE` (`FOR UPDATE`), `PESSIMISTIC_FORCE_INCREMENT` (lock and bump). A high isolation level doesn't replace them: MySQL's REPEATABLE READ still allows lost updates. A distributed lock doesn't either, because it can expire while the process is still writing.

## Deep dive

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Account> findWithLockById(Long id);
```

`OPTIMISTIC_FORCE_INCREMENT` is for changing a child of an aggregate: adding an `OrderLine` while still bumping the `Order` version so two people editing the same order detect the conflict.

`PESSIMISTIC_WRITE` doesn't block other transactions' plain SELECTs: thanks to MVCC, plain SELECTs read a snapshot and never wait. It only blocks those who also want to lock (`FOR UPDATE`/`FOR SHARE`), UPDATE or DELETE the row. So every code path in the contention must use locking current reads; one path that reads plainly and then overwrites breaks the scheme.

Why you need both a distributed lock (Redis/Redisson) and optimistic locking: the distributed lock reduces contention and avoids duplicate work (one worker per job), but it can be lost through GC pauses, network partitions or an expired TTL, leaving two processes believing they own it. A version check (or fencing token) in the database is the final guard for correctness.

## Tips & follow-ups

- Follow-up: what SQL does `PESSIMISTIC_READ` produce on PostgreSQL and MySQL? `FOR SHARE` (PG), `FOR SHARE`/`LOCK IN SHARE MODE` (MySQL).
- Senior angle: always set a lock timeout; use `SKIP LOCKED` (hint `-2`) for work queues.
- **Common misconception:** `FOR UPDATE` stops others from reading the row. Only locking reads have to wait.
