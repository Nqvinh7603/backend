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

**Check-then-act** ("check, then do") is **two separate steps**, so two concurrent requests both see "not there yet" and create a duplicate. Let **the database check and write in one operation**.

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

1. Two separate steps race under concurrency.
2. Use a **unique constraint + upsert**.
3. `@Transactional` or `synchronized` doesn't fix it.

## 1. How does the race happen?

Like two people who both see an empty seat and sit down at once: each "saw correctly", but together it's wrong.

```text
A: SELECT email = x  → none
B: SELECT email = x  → none
A: INSERT x;  B: INSERT x  → duplicate
```

## 2. How do you write get-or-create correctly?

```sql
INSERT INTO customer(email, name) VALUES (?, ?)
ON CONFLICT (email) DO NOTHING;        -- PostgreSQL
SELECT id FROM customer WHERE email = ?;
```

**The unique constraint is the real guard**: the database makes sure only one side wins. A check in code only gives a nicer error.

## 3. Which fixes are wrong?

- **SELECT then INSERT in `@Transactional`**: a transaction doesn't merge two steps into one.
- **`synchronized`**: locks inside one JVM only, useless with several instances.
- **`FOR UPDATE` on a row that doesn't exist**: there's no row to lock.

## Follow-up questions

- **What about counters (seats, stock)?** `UPDATE ... SET n = n - 1 WHERE id = ? AND n > 0`, 0 rows means sold out.
- **What if the client resends the request?** Add an idempotency key (a "do it once" code).
- **Trap:** "Wrapping it in a transaction removes the race." A transaction doesn't turn read-then-write into one step.
