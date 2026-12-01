---
title: "How do you model availability and prevent double booking in a room booking system?"
level: mid
access: pro
order: 420
subtopic: domain-cases
tags: [booking, concurrency, data-modeling]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [flight-booking-schema-seat-inventory, sync-database-to-elasticsearch]
quiz:
  question: "Each room-night is one row. Two guests book the same room for the night of Dec 20. What reliably prevents a double booking?"
  options:
    - "`SELECT` availability in Java, insert the booking if free"
    - "Filter free rooms in Elasticsearch, then create the booking"
    - "One conditional `UPDATE` on `status = 'OPEN'`; if 0 rows change, roll back"
    - "Cache room status in app memory and check it there"
  answer: 2
  why: "A conditional `UPDATE` checks and claims in one atomic DB step; the second guest updates 0 rows. Checking in Java or ES leaves a race window, and ES is only a copy for filtering."
---

## Short answer

Two models: **one row per day** updated with a **conditional `UPDATE`**, or **date ranges** with an **exclusion constraint** blocking overlaps (PostgreSQL). The final decision **always sits in the database**.

```mermaid
flowchart TD
  R["Book 3 nights"] --> U["UPDATE 3 days<br/>OPEN → BOOKED"]
  U --> C{"Exactly 3 rows<br/>updated?"}
  C -->|"yes"| OK["Commit"]
  C -->|"fewer"| RB["Rollback: sold out"]
```

**3 points to say:**

1. Per day: **one conditional `UPDATE`** on `status = 'OPEN'`, check the **number of updated rows**, roll back if wrong.
2. Per range: an **exclusion constraint** with `daterange` and `&&`, using **half-open `[checkin, checkout)`** ranges.
3. Elasticsearch only **filters candidates**; **the DB decides**.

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

## Follow-up questions

- **Is checkout and check-in on the same day a clash?** Not with half-open ranges `[checkin, checkout)`.
- **Holding a room during payment?** A `HELD` status with `expires_at` and a release job.
- **Pessimistic or optimistic?** The conditional `UPDATE` is a short pessimistic lock; watch for hotspots when many people compete for one room on a holiday.
- **Trap:** `SELECT` to check availability, then `INSERT`: two requests both see it free and both book.
