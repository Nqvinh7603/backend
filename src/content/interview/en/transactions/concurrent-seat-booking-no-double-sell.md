---
title: "How do you design seat holds/booking so a seat is never sold twice under concurrency?"
level: senior
access: pro
order: 350
subtopic: concurrency-control
tags: [booking, concurrency, system-design]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, orm-va-jpa-phan-2]
related: [check-then-act-race-get-or-create, select-for-update-skip-locked, database-deadlock-prevention, double-entry-ledger-design]
---

## Short answer

Push correctness down into the database with **one atomic operation**: for a specific seat, an **UPDATE conditioned on `status = 'AVAILABLE'`** and a check of the affected row count; for quantity-based allotments, `held + ? <= capacity` right in the `WHERE`. Add a **unique constraint** as the last guard, keep hold transactions **very short**, make holds **expire**, and use an **idempotency key** per request.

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

## Summary

- One conditional UPDATE, check the row count.
- Unique/check constraints as the last guard.
- Short transactions, expiring holds.
- Idempotency keys stop retries from holding more.

## Follow-up questions

- **Auto-assigning seats?** `SKIP LOCKED` so each request grabs a different free seat.
- **How do you split the data?** Hold state (short-lived) separate from issued tickets (immutable) and the money ledger.
- **Hundreds of people fighting over one flight?** See the fold below.
- **Trap:** "Checking for free seats in code and then saving is fine with `@Transactional`." That is exactly check-then-act.

::::deep[Surviving a rush on one flight (holiday peaks)]
The problem is **contention on one row**, not total throughput. Keep the transaction to just UPDATE + INSERT; compute prices and call external services beforehand; push side effects through an outbox; set `lock_timeout`. A single-row counter tops out at about **1 / lock hold time** (5 ms held means roughly 200 per second). If measurements say that's not enough, pre-decrement in Redis with a TTL, or put a virtual queue in front of the booking page. The load test must hammer **one flight**, not spread evenly.
::::
