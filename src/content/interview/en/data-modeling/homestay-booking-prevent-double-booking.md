---
title: "How do you model availability and prevent double booking in a room booking system?"
level: mid
access: pro
order: 420
subtopic: domain-cases
tags: [booking, concurrency, data-modeling]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [flight-booking-schema-seat-inventory, sync-database-to-elasticsearch]
---

## Short answer

There are two models: **one row per day** `(room_id, date, status, price)`, or **store the booking's date range** with an **exclusion constraint** that blocks overlaps (PostgreSQL). With the per-day model, booking 3 nights is **one conditional `UPDATE`** with `status = 'OPEN'` over three rows; check that **exactly 3 rows** changed, otherwise roll back. The final decision **always lives in the database**.

## 1. How does the per-day model work?

```sql
UPDATE room_day SET status = 'BOOKED', booking_id = :b
WHERE room_id = :r AND day >= :checkin AND day < :checkout
  AND status = 'OPEN';
-- affected rows must equal the nights, otherwise ROLLBACK
```

The later transaction **waits on the row locks**; when it runs, it re-evaluates the condition (`status` is now `BOOKED`), updates fewer rows, and rolls back. **No prior `SELECT` needed**.

## 2. How does the range model work?

```sql
CREATE EXTENSION btree_gist;
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&)
  WHERE (status <> 'CANCELLED');
```

The DB **blocks overlapping ranges itself**, even under concurrency. MySQL lacks this: lock the room row (`SELECT ... FOR UPDATE`) and check for overlap.

## 3. Which model do you pick?

| Aspect | One row per day | Range + exclusion |
|---|---|---|
| Per-day price and status | Easy | Hard |
| Monthly "which days are free" | Easy | Must compute |
| Row count | Rooms × 365, needs a pre-generation job | One row per booking |
| Available in MySQL | Yes | No |

## 4. Can Elasticsearch decide availability?

**No.** ES filters **candidates** (location, amenities, price), but the calendar changes with every booking and ES lags by seconds. The final check and lock belong in the DB.

## Summary

- Per day: one conditional `UPDATE`, count the affected rows.
- Per range: an exclusion constraint with `daterange` and `&&`.
- Half-open ranges `[checkin, checkout)`.
- ES only filters candidates; the DB decides.

## Follow-up questions

- **Is checkout and check-in on the same day a clash?** Not with half-open ranges `[checkin, checkout)`.
- **Holding a room during payment?** A `HELD` status with `expires_at` and a release job.
- **Pessimistic or optimistic?** The conditional `UPDATE` is a short pessimistic lock; watch for hotspots when many people compete for one room on a holiday.
- **Trap:** `SELECT` to check availability, then `INSERT`: two requests both see it free and both book.
