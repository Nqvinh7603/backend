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

Hold the seat with one conditional `UPDATE`, then look at the affected row count: 0 rows means someone already holds it. Add a unique constraint on tickets and an idempotency key for repeated requests.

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

## 1. Holding a seat with a conditional `UPDATE`

Customers A and B both click to hold seat 5A, and their requests land on two different servers. Both run this statement:

```sql
UPDATE seat SET status = 'HELD', hold_id = ?, expires_at = ?
WHERE id = ? AND status = 'AVAILABLE';   -- 0 rows = already held
```

Checking that the seat is free and holding it happen in one statement, so no other request can slip in between. The application reads the row count: 1 means continue, 0 means ask the customer to pick another seat.

## 2. The row lock gives the later request 0 rows

A's request arrives first, so its `UPDATE` locks the row for 5A. B's request has to wait. When A commits, the database re-checks B's `WHERE` against the latest version, sees `HELD` and updates nothing. READ COMMITTED is enough; SERIALIZABLE isn't needed.

When holding several seats at once, lock them in id order to avoid deadlocks.

## 3. Unique constraint, idempotency key and hold expiry

`UNIQUE(flight_id, seat_no)` on issued tickets blocks a double sale even when the code has a bug. With an idempotency key, a request resent after a network failure gets the earlier result and doesn't hold another seat.

A `HELD` seat past its `expires_at` must count as free in both the seat search and the condition of the `UPDATE` above. Then a late cleanup job doesn't leave seats stuck. When issuing the ticket, check `hold_id` again so an earlier holder whose hold expired can't take the seat.

## Follow-up questions

- **What if the system assigns seats automatically?** `FOR UPDATE SKIP LOCKED`, so each request takes a different seat.
- **Hundreds of people fighting for one flight?** Keep the transaction very short and move slow work outside it; if overloaded, use a virtual queue.
- **Trap:** Running a `SELECT`, seeing a free seat and then calling `save` in Java is check-then-act. Two requests both read it as free and the seat is sold twice.
