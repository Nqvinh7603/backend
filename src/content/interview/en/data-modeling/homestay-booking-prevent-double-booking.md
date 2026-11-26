---
title: "How do you model availability and prevent double booking in a room booking system?"
level: mid
access: pro
order: 1120
tags: [booking, concurrency, data-modeling]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [flight-booking-schema-seat-inventory, sync-database-to-elasticsearch]
---

## Short answer

Two models: one row per day `(room_id, date, status, price)`, or store the booking's date range with an exclusion constraint that forbids overlaps (PostgreSQL). With the per-day model, booking 3 nights is one conditional `UPDATE ... WHERE status = 'OPEN'` over three rows in a transaction; check exactly 3 rows were updated, otherwise roll back. The final decision always lives in the database, not in a cache or Elasticsearch.

## Deep dive

### One row per day

```sql
UPDATE room_day SET status = 'BOOKED', booking_id = :b
WHERE room_id = :r AND day >= :checkin AND day < :checkout
  AND status = 'OPEN';
-- affected rows must equal the number of nights, else ROLLBACK
```

The later transaction waits on the row locks, then re-evaluates the condition (`status` is now `BOOKED`) and updates fewer rows → rollback. No prior `SELECT` needed. Good when price and status vary per day and you need a month calendar; the downside is many rows (rooms × 365) and a job to pre-generate the date window.

### Date range + exclusion constraint

```sql
CREATE EXTENSION btree_gist;
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&)
  WHERE (status <> 'CANCELLED');
```

Nothing is pre-generated, and the DB rejects overlapping ranges even under concurrency. Downsides: computing "which days are free" and per-day pricing is harder; MySQL has no equivalent, so you lock the room row (`SELECT ... FOR UPDATE`) and check overlap.

### Search

Elasticsearch filters candidates (location, amenities, price), but it must not be the source of truth for availability: the calendar changes with every booking and ES lags by seconds. The final check and lock happen in the DB.

## Tips & follow-ups

- Use half-open ranges `[checkin, checkout)` so a checkout and a check-in on the same day do not conflict.
- Temporary holds during payment: a `HELD` status with `expires_at` and a release job.
- Senior point: compare the pessimistic conditional UPDATE with optimistic locking, and point out the hotspot when many users compete for the same room on holidays.
- **Common misconception:** `SELECT` to check availability, then `INSERT` the booking — two requests both see it free and both succeed.
