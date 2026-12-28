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

Either one row per room per night, held with a conditional `UPDATE`, or date ranges with a constraint that blocks overlaps (PostgreSQL). The database always makes the final decision.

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

## 1. Holding a room with an UPDATE on `room_day`

Two guests book the same room, checking in on December 20 and out on December 23. The `room_day` table has three rows, for the nights of the 20th, 21st and 22nd, and both requests run this:

```sql
UPDATE room_day SET status = 'BOOKED', booking_id = :b
WHERE room_id = :r AND day >= :checkin AND day < :checkout
  AND status = 'OPEN';
-- updated rows must equal the number of nights, else ROLLBACK
```

The first request locks and updates all three rows. The second waits for the lock, finds `status` already `BOOKED` when its turn comes, updates 0 rows and rolls back. If just one night was already taken, the count is two and it rolls back as well.

## 2. An exclusion constraint blocks overlapping date ranges

This model stores one row per booking. PostgreSQL rejects any booking that overlaps an existing one for the same room, even when two inserts run at the same time:

```sql
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&)
  WHERE (status <> 'CANCELLED');
```

The constraint needs the `btree_gist` extension. MySQL has no such constraint, so you lock the room's row with `SELECT ... FOR UPDATE`, then check for overlap and insert.

## 3. Choose `room_day` when prices change by night

Homestays often have separate weekend prices, so one row per night is more convenient because price and status sit right on it. In return you need a job that creates the rows ahead of time. If prices don't vary by date and you are on PostgreSQL, date ranges are more compact.

Elasticsearch can filter by location and price but runs a few seconds behind, so the booking itself still has to go through the database.

## Follow-up questions

- **Do a check-out and a new check-in on the same day clash?** No, because the half-open range `[checkin, checkout)` leaves out the check-out day.
- **How do you hold a room while waiting for payment?** Use a `HELD` status with `expires_at`, and a job that releases expired holds.
- **Trap:** Running `SELECT`, seeing the room free, then `INSERT`. When two requests both `SELECT` before either one inserts, both guests get a confirmation.
