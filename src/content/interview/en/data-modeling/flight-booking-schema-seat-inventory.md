---
title: "How do you design a flight booking schema: seat inventory, overbooking and the flight search index?"
level: mid
access: pro
order: 1130
tags: [booking, data-modeling, index]
posts: [thiet-ke-database-dat-ve-may-bay]
related: [homestay-booking-prevent-double-booking, foreign-keys-and-relationship-tables, timestamp-vs-datetime-timestamptz]
---

## Short answer

Core tables: `airport` (IATA code as key), `flight` (auto-increment id, two FKs to airport, times stored as `timestamptz`), `booking`, `passenger` and `booking_passenger`. Seat inventory can be a per-class counter (simple, allows overbooking, but one hot row) or per-seat rows (seat selection, no overbooking); airlines usually combine them: sell against counters, assign seats at check-in. The flight search index: `(departure_airport, arrival_airport, departure_time)`.

## Deep dive

### Overbooking done right

A known share of passengers no-show, so the sell limit is `floor(capacity × (1 + rate))`. A booking of `q` seats is valid only if `booked + q ≤ sell_limit` — add `q` before comparing, otherwise group bookings overshoot. Put the condition in the `UPDATE` itself:

```sql
UPDATE flight_class
SET booked = booked + :q
WHERE flight_id = :f AND class = 'Y'
  AND booked + :q <= sell_limit;          -- 0 rows = sold out
-- sell_limit is a generated column, plus CHECK (booked <= sell_limit)
```

The rate is per flight and class (business is often 0); lowering the rate below what is already sold needs its own process.

### Time

A flight spans two time zones: local times without zones make the duration calculation wrong, and `CHECK (arrival > departure)` can be wrong for westbound flights. Store instants (`timestamptz`, or UTC in `DATETIME`), keep the IANA zone on the `airport` table, convert to local time for display.

### Index

The two equality columns first, the time range column last; after a range column, later columns cannot narrow the scan. Verify with `EXPLAIN ANALYZE` on realistic data.

## Tips & follow-ups

- Per-seat: PK `(flight_id, seat_no)` prevents double-selling a seat; contention is spread over many rows.
- Hot counters at peak season: consider splitting a class into buckets or queuing holds.
- Senior point: reviewing the business formula (`booked < total × rate` is wrong under either reading) matters as much as reviewing the SQL.
- **Common misconception:** compare `booked < sell_limit`, then add — group bookings will exceed the limit.
