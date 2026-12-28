---
title: "What is check-then-act? Two requests both \"create if missing\" — how do you avoid duplicates?"
level: mid
access: pro
order: 310
subtopic: concurrency-control
tier: extended
tags: [race-condition, unique-constraint, upsert]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, transaction-isolation-locking, xu-ly-loi-spring-boot]
related: [concurrent-seat-booking-no-double-sell, database-deadlock-prevention, lost-update-write-skew-serializable]
quiz:
  question: "PostgreSQL: two requests both `SELECT`, see the email is missing, then `INSERT`; the app runs 3 instances. What reliably prevents duplicates?"
  options:
    - "Wrap the SELECT and INSERT in the same `@Transactional`"
    - "Mark the user-creation method `synchronized`"
    - "`SELECT ... FOR UPDATE` on the email before the INSERT"
    - "A unique constraint on email + upsert with `ON CONFLICT DO NOTHING`"
  answer: 3
  why: "A unique constraint lets the database check and write in one atomic step, so only one side wins. A transaction does not make SELECT-then-INSERT atomic, `FOR UPDATE` has no row to lock, and `synchronized` only locks within one JVM."
  wrong:
    - "At the default isolation the two transactions cannot see each other's uncommitted row, so both SELECT nothing and INSERT."
    - "`synchronized` only locks inside one JVM. Two requests landing on different instances still run in parallel."
    - "`FOR UPDATE` only locks rows that exist. With no such email there is no row to lock, so both carry on."
---

## Short answer

Check-then-act means checking first and acting afterwards, in two separate steps. Two concurrent requests both see "not there" and both create. Let the database check and write in one statement.

```mermaid
flowchart TD
  A["Requests A and B both<br/>get-or-create email"] --> I["INSERT ... ON CONFLICT DO NOTHING"]
  I --> U{"Unique constraint"}
  U -->|"one side wins"| W["Row created"]
  U -->|"the other side"| S["Skipped, no duplicate"]
  W --> R["SELECT id by email"]
  S --> R
```

**3 points to say:**

1. Another request can slip in between the check and the write.
2. Use a unique constraint with an upsert.
3. `@Transactional` or `synchronized` doesn't fix it.

## 1. Two sign-ups with the same email create two customers

A user double-clicks "Sign up", and the two requests land on two different instances:

```text
A: SELECT email = x  → none
B: SELECT email = x  → none
A: INSERT x;  B: INSERT x  → duplicate
```

When B reads, A hasn't written anything, so "none" is correct. By the time B writes, that answer is out of date. Testing alone on a dev machine, you will almost never see this bug.

## 2. Get-or-create with `ON CONFLICT DO NOTHING`

```sql
INSERT INTO customer(email, name) VALUES (?, ?)
ON CONFLICT (email) DO NOTHING;        -- PostgreSQL
SELECT id FROM customer WHERE email = ?;
```

The `email` column needs a unique constraint; without one this statement fails with an error. When two `INSERT`s arrive together, one writes the row and the other waits for it to commit, then skips. At READ COMMITTED, the default level, the following `SELECT` sees the row just committed, so both get the same `id`. You can still check first in code to give a friendlier message, but the constraint is what stops duplicates.

## 3. Why `@Transactional`, `synchronized` and `FOR UPDATE` don't stop it

At the default isolation level, two transactions can't see each other's uncommitted rows, so with `@Transactional` both still read nothing. `synchronized` locks inside one JVM only, which is no help with 3 instances. `SELECT ... FOR UPDATE` locks rows that exist, and this email has none yet.

## Follow-up questions

- **What about decrementing seats or stock?** `UPDATE ... SET n = n - 1 WHERE id = ? AND n > 0`; 0 rows updated means sold out.
- **What if the client resends the request?** Add an idempotency key, which lets the server recognize a request it has already handled.
- **Trap:** With a unique constraint but still `SELECT` then `INSERT`, there are no duplicates, but the losing request gets a unique violation and the user sees a 500 unless the code catches it.
