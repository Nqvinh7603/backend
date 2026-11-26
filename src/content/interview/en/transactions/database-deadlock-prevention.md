---
title: "What is a database deadlock, and how do you prevent and handle it?"
level: mid
access: pro
order: 70
tags: [deadlock, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi, optimistic-va-pessimistic-locking]
related: [innodb-gap-lock-next-key-lock, optimistic-vs-pessimistic-locking, concurrent-seat-booking-no-double-sell]
---

## Short answer

A deadlock is two (or more) transactions waiting on each other's locks in a cycle: A holds row 1 and waits for row 2, B holds row 2 and waits for row 1. The database detects it and rolls back one side (MySQL error 1213, PostgreSQL SQLSTATE `40P01`). Prevention is mainly acquiring locks in a consistent order, keeping transactions short and having the right indexes so fewer rows get locked — and always retrying the victim transaction.

## Deep dive

Two customers pick seats 5A and 5B, but one sends `[5A, 5B]` and the other `[5B, 5A]`: each locks its first seat and waits for the second. Fix it by sorting before locking:

```sql
SELECT id FROM seat
WHERE flight_id = ? AND seat_no IN ('5A','5B')
ORDER BY id
FOR UPDATE;
```

Money transfers are the same: the rule "debit the source first, credit the target second" doesn't prevent deadlocks, because A→B and B→A still lock in opposite orders. Lock by account id (lowest first), regardless of direction.

Other measures:

- Short transactions; no external API calls while holding locks.
- Proper indexes so UPDATEs don't scan and over-lock; on MySQL consider READ COMMITTED to reduce gap locks.
- Avoid "SELECT FOR UPDATE a missing id, then INSERT"; use `INSERT ... ON DUPLICATE KEY`/`ON CONFLICT`.
- Set `lock_timeout`/`innodb_lock_wait_timeout` so lock waits can't drag on forever.

Investigation: `SHOW ENGINE INNODB STATUS` (LATEST DETECTED DEADLOCK), enable `innodb_print_all_deadlocks`; PostgreSQL logs details and offers `log_lock_waits`.

## Tips & follow-ups

- Follow-up: are occasional deadlocks normal? Under high load, yes; what matters is retrying and monitoring the rate.
- Senior angle: retries belong outside the transaction, bounded, with jitter.
- **Common misconception:** deadlocks are a database bug. They come from the lock ordering in application code.
