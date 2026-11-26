---
title: "What is check-then-act? Two requests both \"create if missing\" — how do you avoid duplicates?"
level: mid
access: pro
order: 120
tags: [race-condition, unique-constraint, upsert]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, transaction-isolation-locking, xu-ly-loi-spring-boot]
related: [concurrent-seat-booking-no-double-sell, database-deadlock-prevention, lost-update-write-skew-serializable]
---

## Short answer

Check-then-act is the "check a condition, then act" pattern (`if (!exists) insert`, `if (seats > 0) seats--`) executed as two separate steps. Under concurrency both requests see the condition as true before either acts, producing duplicates or overselling. The fix is letting the database check and act in one atomic operation: a unique constraint plus upsert, or a conditional UPDATE.

## Deep dive

A correct get-or-create:

```sql
-- PostgreSQL
INSERT INTO customer(email, name) VALUES (?, ?)
ON CONFLICT (email) DO NOTHING;
SELECT id FROM customer WHERE email = ?;
-- MySQL: INSERT ... ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)
```

Or in code: try the INSERT, catch `DataIntegrityViolationException` (unique violation) and SELECT again. The unique constraint is the only truly correct guard; any app-level check is just an optimisation.

Wrong approaches:

- `SELECT` then `INSERT` inside `@Transactional`: a transaction doesn't make the two steps atomic under READ COMMITTED/REPEATABLE READ.
- `SELECT ... FOR UPDATE` on a row that doesn't exist yet: nothing to lock on PostgreSQL; on MySQL you get gap locks and easy deadlocks when both INSERT.
- `synchronized` or JVM locks: useless with multiple instances.

For counters, fold the check into the write: `UPDATE flight SET available = available - 1 WHERE id = ? AND available > 0`, then check the affected row count.

## Tips & follow-ups

- Follow-up: constraints that unique can't express (non-overlapping time ranges)? PostgreSQL has exclusion constraints (`EXCLUDE USING gist`); otherwise lock a shared parent row.
- Senior angle: combine with an idempotency key so client retries don't create a second record.
- **Common misconception:** wrapping it in a transaction removes the race. Transactions isolate; they don't serialise read-then-write logic.
