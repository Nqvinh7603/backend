---
title: "How do you design a flight booking schema: seat inventory, overbooking and the flight search index?"
level: mid
access: pro
order: 430
subtopic: domain-cases
tags: [booking, data-modeling, index]
posts: [thiet-ke-database-dat-ve-may-bay]
related: [homestay-booking-prevent-double-booking, foreign-keys-and-relationship-tables, timestamp-vs-datetime-timestamptz]
quiz:
  question: "Economy seats are sold with overbooking (`sell_limit` above the seat count). Which way of taking seats is correct under concurrent purchases?"
  options:
    - "`SELECT booked` in Java, then `UPDATE` to add if space remains"
    - "Insert a row for each specific seat at the moment of sale"
    - "Add `CHECK (booked <= seat_count)` and still allow overbooking"
    - "One conditional `UPDATE` with `booked + q <= sell_limit`, checking rows updated"
  answer: 3
  why: "The condition lives inside the `UPDATE`, so check and decrement are one atomic step. Checking first in Java races; per-seat rows or a `CHECK` on real seats cannot overbook."
---

## Short answer

Seat inventory has two models: a **per-class counter** (can overbook, but one hot row) or **per-seat rows** (seat selection, no overbooking). Airlines usually **combine** them: sell by counter, assign seats at check-in.

```mermaid
flowchart TD
  S["Customer searches"] -->|"index: from, to, time"| F["flight"]
  F --> B["Sell by class counter"]
  B -->|"booked + q <= sell_limit"| OK["booking"]
  OK --> C["Check-in:<br/>assign a seat"]
```

**3 points to say:**

1. **Class counter** for selling, **specific seat** at check-in; overbook with a `sell_limit` above the real seat count.
2. The condition **`booked + q <= sell_limit`** lives inside the `UPDATE`, not in a prior Java check.
3. Flight times stored as an **instant** (`timestamptz`), zone in the airport table; the search index: **two equality columns first, departure time last**.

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

## Follow-up questions

- **The counter is too hot in peak season?** Split the class into several buckets, or take reservations through a queue.
- **Does reviewing the formula matter?** As much as reviewing the SQL: `booked < total × rate` is wrong under either reading.
- **Trap:** Comparing `booked < sell_limit` and then adding: group bookings overshoot the limit.
