---
title: "How do you design seat holds/booking so a seat is never sold twice under concurrency?"
level: senior
access: pro
order: 130
tags: [booking, concurrency, system-design]
posts: [dat-ve-may-bay-giu-ghe-dong-thoi, orm-va-jpa-phan-2]
related: [check-then-act-race-get-or-create, select-for-update-skip-locked, database-deadlock-prevention, double-entry-ledger-design]
---

## Short answer

Push correctness into the database with one atomic operation: for a specific seat, `UPDATE seat SET status = 'HELD', hold_id = ?, expires_at = ? WHERE id = ? AND status = 'AVAILABLE'` and check the affected row count; for capacity-based inventory, `UPDATE ... SET held = held + ? WHERE id = ? AND held + ? <= capacity`. Add a unique constraint as the last line of defence, keep the hold transaction tiny, give holds an expiry, and use idempotency keys for requests.

## Deep dive

Why a conditional UPDATE is correct under READ COMMITTED with no prior lock: the UPDATE locks the row; if another transaction is modifying it, it waits, then re-evaluates the `WHERE` against the latest committed version (PostgreSQL re-check, InnoDB current read). The latecomer sees `status = 'HELD'` and updates zero rows.

Layers of protection:

1. A conditional UPDATE (or `FOR UPDATE` in id order when holding several seats) to beat check-then-act.
2. Constraints: `UNIQUE(flight_id, seat_no)` on issued tickets, `CHECK (held <= capacity)`.
3. Idempotency keys on hold requests so retries don't hold more.
4. Periodic reconciliation to catch anomalies.

Hold expiry: a job every 30–60 seconds releasing expired holds is enough for most businesses, as long as the "free seat" query treats `expires_at < now()` as free, so job lag never affects correctness. Second-level precision is needed for high-value or extremely scarce inventory (event tickets): check expiry inside the payment UPDATE itself.

Handling a spike (a holiday flight with hundreds booking at once): the problem is contention on one row, not total throughput. Keep the transaction to the UPDATE + INSERT, compute prices and call externals beforehand, push side effects through an outbox; set `lock_timeout`. A single-row counter tops out around 1/(lock hold time); if measurements show that's not enough, pre-decrement in Redis with a TTL, or put a virtual queue in front of the booking page. Load tests must target a single flight.

## Tips & follow-ups

- Follow-up: auto-assigning seats? `SKIP LOCKED`, so each request grabs a different free seat.
- Senior angle: separate short-lived hold state from immutable issued tickets and the money ledger.
- **Common misconception:** checking "seats left" in code and then saving is fine with `@Transactional`. That is exactly check-then-act.
