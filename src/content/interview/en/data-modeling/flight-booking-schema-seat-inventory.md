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

Selling from a per-class counter allows overbooking. Storing each seat lets customers pick one. Airlines usually sell from the counter and assign seats at check-in.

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

## 1. Overbooking with a conditional UPDATE on `sell_limit`

Economy has 100 seats, but `sell_limit` is set to 105 because the airline expects a few no-shows. With 104 sold, a group of three would bring it to 107 and has to be refused:

```sql
UPDATE flight_class SET booked = booked + :q
WHERE flight_id = :f AND class = 'Y'
  AND booked + :q <= sell_limit;   -- 0 rows = sold out
```

The condition is inside the `UPDATE`, so the DB checks and adds in one step. If Java runs `SELECT booked` first and `UPDATE` afterwards, two buyers at the same moment both see space and both add to it.

## 2. A class counter for selling, a seat table for check-in

Use the counter for sales: each class on a flight is a single row, and tickets sold may exceed the seat count. The downside is that every purchase in that class competes for the lock on that row.

At check-in the customer needs a specific seat, so store each assigned seat as a row with primary key `(flight_id, seat_no)`. If two people pick 12A, the second gets a duplicate key error. Sell tickets from this table and you could never sell more than the real number of seats.

## 3. Flight times in `timestamptz` and the search index

A flight can leave and arrive in two different time zones. Store its times as instants (`timestamptz`), keep the zone on the `airport` table, and convert to local time only for display.

Customers search by origin, destination and date, so the index is `(departure_airport, arrival_airport, departure_time)`. The two equality columns come first and the range column last.

## Follow-up questions

- **What if the counter gets too hot in peak season?** Split the class into several counter rows, or send holds through a queue.
- **Is business class overbooked?** Usually not. `sell_limit` is set per flight and class.
- **Trap:** Writing the condition as `booked < sell_limit` and then adding `q`. At 104 of 105, a group of three still gets through and makes it 107.
