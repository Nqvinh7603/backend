---
title: "How do you design a flight booking schema: seat inventory, overbooking and the flight search index?"
level: mid
access: pro
order: 430
subtopic: domain-cases
tags: [booking, data-modeling, index]
posts: [thiet-ke-database-dat-ve-may-bay]
related: [homestay-booking-prevent-double-booking, foreign-keys-and-relationship-tables, timestamp-vs-datetime-timestamptz]
---

## Short answer

Core tables: `airport` (IATA key), `flight` (auto id, two FKs to airports, times as `timestamptz`), `booking`, `passenger`, `booking_passenger`. **Seat inventory** has two models: **a counter per cabin class** (simple, allows overbooking, but one hot row) or **individual seats** (seat selection, no overbooking). Airlines usually **combine** them: sell against the counter, assign seats at check-in.

## 1. How do the two inventory models differ?

| Aspect | Counter per class | Individual seats |
|---|---|---|
| Seat selection | No | Yes |
| Overbooking | Possible | No |
| Contention | One row | Spread over many rows |
| Prevents double sale | Condition inside `UPDATE` | PK `(flight_id, seat_no)` |

## 2. How do you write overbooking correctly?

A known share of passengers don't show up, so the sell limit is `floor(capacity × (1 + rate))`. A booking of `q` seats is valid only if **`booked + q ≤ sell_limit`**:

```sql
UPDATE flight_class
SET booked = booked + :q
WHERE flight_id = :f AND class = 'Y'
  AND booked + :q <= sell_limit;          -- 0 rows = sold out
-- sell_limit is a generated column, plus CHECK (booked <= sell_limit)
```

The rate is per flight and class (business is often 0). Lowering it below what's already sold needs its own process.

## 3. How do you store flight times?

A flight spans **two time zones**. Storing local times without zones makes subtraction give the wrong duration, and `CHECK (arrival > departure)` can fail for westbound flights.

- Store an **instant** (`timestamptz`, or UTC in `DATETIME`).
- Store the **IANA zone** on the `airport` table.
- Convert to local time **for display**.

## 4. What's the flight search index?

`(departure_airport, arrival_airport, departure_time)`: **two equality columns first, the time range last**. Verify with `EXPLAIN ANALYZE` on real data.

## Summary

- Counter per class for selling, specific seats at check-in.
- The condition `booked + q <= sell_limit` lives inside the `UPDATE`.
- Store flight times as instants; zones on the airport table.
- Index: two equality columns first, departure time last.

## Follow-up questions

- **The counter is too hot in peak season?** Split the class into several buckets, or take reservations through a queue.
- **Does reviewing the formula matter?** As much as reviewing the SQL: `booked < total × rate` is wrong under either reading.
- **Trap:** Comparing `booked < sell_limit` and then adding: group bookings overshoot the limit.
