---
title: "What is check-then-act? Two requests both \"create if missing\" — how do you avoid duplicates?"
level: mid
access: pro
order: 330
subtopic: concurrency-control
tags: [race-condition, unique-constraint, upsert]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, transaction-isolation-locking, xu-ly-loi-spring-boot]
related: [concurrent-seat-booking-no-double-sell, database-deadlock-prevention, lost-update-write-skew-serializable]
---

## Short answer

**Check-then-act** is the "check a condition, then act" pattern (`if (!exists) insert`, `if (seats > 0) seats--`) run as **two separate steps**. Under concurrency both requests see the condition as true before either acts: duplicates or overselling. Fix it by letting **the database check and act in one atomic operation**: a unique constraint + upsert, or a conditional UPDATE.

## 1. How does the race happen?

```text
Request A: SELECT ... email = x   → not found
Request B: SELECT ... email = x   → not found
Request A: INSERT email = x
Request B: INSERT email = x       → duplicate (without a unique constraint)
```

## 2. How do you write get-or-create correctly?

```sql
-- PostgreSQL
INSERT INTO customer(email, name) VALUES (?, ?)
ON CONFLICT (email) DO NOTHING;
SELECT id FROM customer WHERE email = ?;
-- MySQL: INSERT ... ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)
```

Or in code: try the INSERT, catch `DataIntegrityViolationException`, then SELECT again. **The unique constraint is the only truly correct guard**; app-level checks are just optimizations.

## 3. Which approaches are wrong?

- **SELECT then INSERT inside `@Transactional`**: a transaction doesn't make two steps atomic at READ COMMITTED/REPEATABLE READ.
- **`SELECT ... FOR UPDATE` on a row that doesn't exist**: PostgreSQL has nothing to lock; MySQL takes a gap lock and easily deadlocks when both INSERT.
- **`synchronized` in the JVM**: useless with several instances.

## 4. What about counters?

Fold the check into the write, then look at the affected row count:

```sql
UPDATE flight SET available = available - 1
WHERE id = ? AND available > 0;   -- 0 rows = sold out
```

## Summary

- A split check-then-act races under concurrency.
- Let the DB do it atomically: unique + upsert, conditional UPDATE.
- The unique constraint is the last line of defense.
- Transactions and JVM locks don't fix it.

## Follow-up questions

- **Constraints a unique index can't express, like non-overlapping time ranges?** PostgreSQL has exclusion constraints (`EXCLUDE USING gist`); otherwise lock a shared parent row.
- **A client retry creates a second record?** Add an idempotency key to the request.
- **Would SERIALIZABLE fix it?** Yes, but you must retry on aborts; an upsert is simpler and cheaper.
- **Trap:** "Wrapping it in a transaction removes the race." Transactions isolate; they don't serialize read-then-write logic.
