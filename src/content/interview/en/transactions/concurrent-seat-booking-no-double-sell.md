---
title: "How do you design seat holds/booking so a seat is never sold twice under concurrency?"
level: senior
access: pro
order: 350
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
---

## Short answer

Push correctness down into the database with **one conditional UPDATE** (`status = 'AVAILABLE'`, or `held + ? <= capacity`) and **check the affected row count**. Add a **unique constraint** as the last line of defense, make holds **expire**, and use an **idempotency key** per request.

```mermaid
flowchart TD
  A["Customers A and B<br/>both hold seat 5A"] --> U["UPDATE ... WHERE<br/>status = 'AVAILABLE'"]
  U -->|"A arrives first"| H["A: 1 row, HELD"]
  U -->|"B waits, re-checks WHERE"| Z["B: 0 rows, seat gone"]
  H --> C["UNIQUE on issued tickets<br/>last line of defense"]
```

**3 points to say:**

1. **One conditional UPDATE**: 0 rows means someone else holds it; it is correct even at **READ COMMITTED** because the UPDATE locks the row and **re-evaluates `WHERE`**.
2. Last line of defense: **`UNIQUE(flight_id, seat_no)`**, `CHECK (held <= capacity)`; an **idempotency key** so retries don't hold more.
3. **Very short** transactions and **expiring** holds: the "free seats" query treats **`expires_at < now()` as free**, so a 30–60 second cleanup job doesn't affect correctness.

## 1. What does the hold statement look like?

```sql
-- a specific seat
UPDATE seat SET status = 'HELD', hold_id = ?, expires_at = ?
WHERE id = ? AND status = 'AVAILABLE';        -- 0 rows = someone else holds it

-- quantity-based
UPDATE allotment SET held = held + ?
WHERE id = ? AND held + ? <= capacity;
```

## 2. Why is it correct at READ COMMITTED without locking first?

The UPDATE **locks the row**. If another transaction is modifying it, it **waits**, then **re-evaluates the `WHERE`** on the latest committed version (PostgreSQL re-check, InnoDB current read). The later request sees `HELD` and updates 0 rows.

## 3. What are the layers of protection?

1. **Conditional UPDATE** (or `FOR UPDATE` in id order when holding several seats).
2. **Constraints**: `UNIQUE(flight_id, seat_no)` on issued tickets, `CHECK (held <= capacity)`.
3. **Idempotency key**: retries don't hold more.
4. **Periodic reconciliation** to catch anomalies.

## 4. How do you handle hold expiry?

- A job every **30–60 seconds** releasing expired holds is enough for most businesses, as long as the "available seats" query treats **`expires_at < now()` as available**: job lag doesn't affect correctness.
- High-value, very scarce inventory (event tickets): check expiry inside the payment UPDATE itself.

## Follow-up questions

- **Auto-assigning seats?** `SKIP LOCKED` so each request grabs a different free seat.
- **How do you split the data?** Hold state (short-lived) separate from issued tickets (immutable) and the money ledger.
- **Hundreds of people fighting over one flight?** See the fold below.
- **Trap:** "Checking for free seats in code and then saving is fine with `@Transactional`." That is exactly check-then-act.

::::deep[Surviving a rush on one flight (holiday peaks)]
The problem is **contention on one row**, not total throughput. Keep the transaction to just UPDATE + INSERT; compute prices and call external services beforehand; push side effects through an outbox; set `lock_timeout`. A single-row counter tops out at about **1 / lock hold time** (5 ms held means roughly 200 per second). If measurements say that's not enough, pre-decrement in Redis with a TTL, or put a virtual queue in front of the booking page. The load test must hammer **one flight**, not spread evenly.
::::
