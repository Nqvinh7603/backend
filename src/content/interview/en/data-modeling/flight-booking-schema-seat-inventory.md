---
title: "How do you design a flight booking schema: seat inventory, overbooking and the flight search index?"
level: mid
access: pro
order: 430
subtopic: domain-cases
tier: extended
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
  wrong:
    - "There is a gap between the `SELECT` and the `UPDATE`: two buyers both see space and both add, going past `sell_limit`."
    - "With one row per seat you can only sell the real number of seats, never more."
    - "A `CHECK` against `seat_count` fails as soon as `booked` passes the real seat count, which forbids overbooking."
---

## Short answer

Seat inventory has two forms: a **per-class counter** (can oversell, but one hot row) or **per seat** (seat selection possible). Airlines usually **combine** the two.

```mermaid
flowchart TD
  S["Customer searches"] -->|"index: from, to, time"| F["flight"]
  F --> B["Sell by class counter"]
  B -->|"booked + q <= sell_limit"| OK["booking"]
  OK --> C["Check-in:<br/>assign a seat"]
```

**3 points to say:**

1. Sell by counter, assign seats later.
2. Check and decrement in one `UPDATE`.
3. Store flight times as instants.

## 1. What is overbooking, and how is it written correctly?

Like a restaurant taking 105 bookings for 100 tables because it knows a few guests won't show. The sell limit `sell_limit` is above the real seat count; booking `q` seats is valid only if **`booked + q ≤ sell_limit`**:

```sql
UPDATE flight_class SET booked = booked + :q
WHERE flight_id = :f AND class = 'Y'
  AND booked + :q <= sell_limit;   -- 0 rows = sold out
```

The condition sits inside the `UPDATE`, so check and decrement are one step; check first in Java and two buyers both get through.

## 2. Counter or per seat?

| Criterion | Per-class counter | Per seat |
|---|---|---|
| Seat selection | no | yes |
| Overselling | possible | no |
| Preventing double sale | condition in the `UPDATE` | primary key `(flight_id, seat_no)` |

## 3. Flight times and the search index?

- A flight spans **two time zones**: store an **instant** (`timestamptz`), keep the zone on the `airport` table, convert to local time for display.
- Search index `(departure_airport, arrival_airport, departure_time)`: the two equality columns first, the time range last.

## Follow-up questions

- **Counter too hot in peak season?** Split the class into several parts, or hold seats through a queue.
- **Is business class overbooked?** Usually not: the rate is set per flight and class.
- **Trap:** checking `booked < sell_limit` and then adding: a group booking overshoots the limit.
