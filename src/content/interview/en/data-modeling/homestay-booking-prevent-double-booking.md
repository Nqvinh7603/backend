---
title: "How do you model availability and prevent double booking in a room booking system?"
level: mid
access: pro
order: 420
subtopic: domain-cases
tier: extended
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
  wrong:
    - "Both guests `SELECT`, both see the room free, and both insert; the gap between check and write remains."
    - "ES is a search copy that trails the database, so a room just booked can still show as free."
    - "Each instance has its own memory, so it cannot see bookings made on another instance, and a restart loses the state."
---

## Short answer

Two models: **one row per room per night**, held with a **conditional `UPDATE`**; or **date ranges** with a constraint that blocks overlaps (PostgreSQL). The final decision **always lives in the database**.

```mermaid
flowchart TD
  R["Book 3 nights"] --> U["UPDATE 3 days<br/>OPEN → BOOKED"]
  U --> C{"Exactly 3 rows<br/>updated?"}
  C -->|"yes"| OK["Commit"]
  C -->|"fewer"| RB["Rollback: sold out"]
```

**3 points to say:**

1. Check and hold in one `UPDATE`.
2. Half-open date ranges.
3. Elasticsearch only filters candidates.

## 1. How does one row per night work?

Like a football-pitch booking sheet: each cell is one pitch in one time slot; whoever crosses it out first wins, and the next person sees it taken.

```sql
UPDATE room_day SET status = 'BOOKED', booking_id = :b
WHERE room_id = :r AND day >= :checkin AND day < :checkout
  AND status = 'OPEN';
-- updated rows must equal the number of nights, else ROLLBACK
```

The later request **waits for the row lock**, then sees `status` is already `BOOKED`, updates too few rows and rolls back. No `SELECT` needed first.

## 2. How does the date-range model work?

```sql
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&)
  WHERE (status <> 'CANCELLED');
```

The DB itself blocks two overlapping ranges, even when booked concurrently (needs the `btree_gist` extension). MySQL lacks this: lock the room row with `SELECT ... FOR UPDATE` and then check for overlap.

## 3. Which model do you choose?

- **One row per night**: easy per-day prices, statuses and month calendars; needs a job to pre-create rows.
- **Date ranges**: one row per booking, more compact, but PostgreSQL only.
- Elasticsearch filters candidates (location, price) but lags by seconds, so it can't decide availability.

## Follow-up questions

- **Is checking out and checking in on the same day an overlap?** No, if you use half-open ranges `[checkin, checkout)`.
- **Holding a room during payment?** A `HELD` status with `expires_at` and a release job.
- **Trap:** `SELECT` to check availability, then `INSERT`: two requests both see it free and both book.
