---
title: "How do you design seat holds/booking so a seat is never sold twice under concurrency?"
level: senior
access: max
order: 360
subtopic: concurrency-control
tags: [booking, concurrency, system-design]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, orm-va-jpa-phan-2]
related: [check-then-act-race-get-or-create, select-for-update-skip-locked, database-deadlock-prevention, double-entry-ledger-design]
quiz:
  question: "READ COMMITTED: two people send `UPDATE seats SET status = 'HELD' WHERE id = ? AND status = 'AVAILABLE'` at once. Result?"
  options:
    - "One gets 1 row; the other waits for the lock, re-checks `WHERE`, gets 0 rows"
    - "Both get 1 row, since READ COMMITTED cannot prevent it; you need SERIALIZABLE"
    - "The second one always fails with a deadlock and must retry"
    - "Both get 0 rows because they lock each other"
  answer: 0
  why: "UPDATE locks the row and re-evaluates `WHERE` against the latest committed version, so the second one sees `HELD` and gets 0 rows. That is why checking the affected row count is enough; no SERIALIZABLE needed."
  wrong:
    - "The later one waits for the row lock, re-checks `WHERE` on the committed row, sees `HELD` and gets 0. READ COMMITTED is enough."
    - "There is one row and one lock, so the later one just waits. A deadlock needs two sides holding locks and waiting on each other."
    - "The first one takes the lock and updates normally, getting 1 row. Only the later one gets 0."
---

## Short answer

Hold a seat with **one conditional UPDATE**, then **check the affected row count**: 0 rows means someone else holds it. Add a **unique constraint** and an **idempotency key**.

```mermaid
flowchart TD
  A["Customers A and B<br/>both hold seat 5A"] --> U["UPDATE ... WHERE<br/>status = 'AVAILABLE'"]
  U -->|"A arrives first"| H["A: 1 row, HELD"]
  U -->|"B waits, re-checks WHERE"| Z["B: 0 rows, seat gone"]
  H --> C["UNIQUE on issued tickets<br/>last line of defense"]
```


**3 points to say:**

1. One conditional UPDATE, 0 rows means you lost.
2. A unique constraint is the last line of defence.
3. Holds expire; a repeated request doesn't hold more.

## 1. What does the hold look like?

Like a ticket desk with one sticker per seat: whoever sticks it first owns the seat, the next person sees the sticker.

```sql
UPDATE seat SET status = 'HELD', hold_id = ?, expires_at = ?
WHERE id = ? AND status = 'AVAILABLE';   -- 0 rows = already held
```

## 2. Why no double sale without locking first?

UPDATE **locks the row**. The second buyer **waits**, then the database **re-checks the `WHERE`** on the latest data: the seat is `HELD`, so 0 rows change. It's correct even at READ COMMITTED.

## 3. What are the layers of protection?

- **Conditional UPDATE** (several seats: lock in id order).
- **Constraint**: `UNIQUE(flight_id, seat_no)` on issued tickets.
- **Idempotency key**: a retry doesn't hold another seat.
- **Expiry**: the "free seats" query treats `expires_at < now()` as free, so a late cleanup job never causes errors.

## Follow-up questions

- **Assigning seats automatically?** `FOR UPDATE SKIP LOCKED` so each request takes a different seat.
- **Hundreds fighting for one flight?** Keep the transaction tiny, do slow work outside; if overloaded, use a virtual queue.
- **Trap:** "Checking free seats in code, then saving, is enough." That's check-then-act; it double-sells.
