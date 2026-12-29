---
title: "Designing an airline booking database: relationships, seat inventory and overbooking"
description: "The first booking table works until the first customer buys a round trip. Read every relationship in both directions before drawing, choose how to store free seats, and write the overbooking condition so that a group of three can't slip through."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [data-modeling, er-diagram, seat-inventory, overbooking, composite-index]
---

> **Airline booking database** series: **1. Flights, seats and overbooking** · [2. Holding seats under concurrency](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · [3. Bookings, ledger and history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su)

:::summary
Before drawing tables, write each relationship as a sentence and read it backwards; wherever the answer is "it depends", another table belongs in between. Free seats can be stored as one row per seat or as one number per class, and only the second lets you oversell. When you do oversell, add the new passengers first and compare with the limit afterwards, right inside the `UPDATE`.
:::

::::sheet
### Check cardinality in both directions
Write each relationship as a sentence with its **cardinality** (one or many), then read it in reverse, where mistakes usually show.

- "A flight has many bookings" is correct
- "A booking belongs to one flight" is wrong for round trips
- If the answer is "it depends", add a junction table
- A flight has two foreign keys to airport

### Primary keys for airports and flights
Airports rarely change, so the IATA code works as a natural key. Flights need a **surrogate key** because flight numbers repeat daily.

| Decision | Why |
| --- | --- |
| `airport_code char(3)` as key | Short, stable, universally understood |
| `flight_id` identity | Flight numbers repeat daily |
| Times as `timestamptz` | Routes cross time zones |
| `CHECK (arrival_time > departure_time)` | Blocks input errors |

### One row per seat or a counter per class
One row per seat gives seat choice and prevents double-selling. A counter allows overselling, but every booking updates the same row.

| | One row per seat | Counter per class |
| --- | --- | --- |
| Seat choice | Built in | Assigned in a later step |
| Contention | Spread over many rows | All on one hot row |
| Overbooking | Impossible | Set the limit above the seat count |

### The overbooking condition in the UPDATE
Airlines oversell (**overbooking**) because some passengers never show up. The limit is `floor(capacity × (1 + rate))`, and you add new passengers before comparing.

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId
  AND  fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 rows: nothing left to sell
```

### Composite and partial indexes for booking queries
In an index, equality columns come first and the range column comes last. Free and held seats use a **partial index**.

```mermaid
flowchart TD
  Q["Find flights by route, date"] --> I["(departure_airport, arrival_airport, departure_time)"]
  S["Count free seats"] --> P["Partial WHERE status = 'AVAILABLE'"]
  H["Job releasing expired holds"] --> J["Partial (held_until) WHERE status = 'HELD'"]
```

### Remember
- Read every relationship both ways before drawing it.
- Store absolute instants and keep IANA time zones on the airport table.
- Airlines sell by counter and use the seat map for seat selection.
- `CHECK (booked <= sell_limit)` is the final guard.
### Interview points
- Why aren't passengers a column? → A list in one column breaks 1NF.
- Seat rows or a counter? → Seat rows for seat selection, a counter for overbooking.
- What is wrong with `booked < total × rate`? → It compares before adding, so groups exceed the limit.
### Common mistakes
- Storing local flight times as `timestamp without time zone`.
- Forgetting to index foreign keys, so deleting a parent scans the child table.
- Tying a booking to one flight, which can't represent a round trip.
::::

The first `booking` table of a ticket site has the columns `flight_id`, `passengers` and `amount`. It works until the first customer buys a round trip. The team adds `return_flight_id`. The next week someone wants to change only the return flight, and then a group of 12 arrives while `passengers` is one string of names joined by commas.

All of these were visible beforehand. You only had to write the relationships down as sentences.

## Read table relationships in both directions

"A flight has many bookings." That sounds right. Backwards: "a booking belongs to one flight". Wrong as soon as someone flies there and back. Mistakes tend to show up in the reverse direction, so read every sentence twice. When the honest answer is "it depends", there is a table missing in between, here `booking_direction`, with one row per direction. The same goes for passengers: one booking has several, so they live in `booking_passenger`.

```mermaid
erDiagram
    AIRPORT ||--o{ FLIGHT : "departs / arrives"
    AIRCRAFT ||--o{ FLIGHT : "flies"
    AIRCRAFT ||--o{ SEAT : "has"
    FLIGHT ||--o{ SEAT_AVAILABILITY : "per seat"
    FLIGHT ||--o{ FLIGHT_INVENTORY : "counter per class"
```

Between a flight and airports there are two sentences, "departs from" and "lands at", so `flight` has two foreign keys. Airports can use their IATA code, such as `HAN`, as the primary key, because it is short and hardly ever changes. A flight needs its own id, since flight numbers repeat every day. Copy the fare into the booking at the time of purchase instead of pointing at the price table, or next month's price rise will change old invoices.

## Store flight times as timestamptz to avoid time zone errors

Hanoi to Tokyo takes 5 hours. Store the local time at each end without a zone, subtract, and you get 7, because Tokyo is 2 hours ahead of Hanoi. Store flight times as `timestamptz`, a single instant for the whole world, and keep the zone, such as `Asia/Tokyo`, on the airport table for display only. Add `CHECK (arrival_time > departure_time)` to catch typing mistakes.

## Store seat inventory as one row per seat or as a counter

This is the biggest decision in the whole schema. About 400 flights a day with 180 seats each make 26 million rows a year if every seat is a row. PostgreSQL can live with that. What needs careful thought is peak time, when many people book the same flight.

With a row per seat, customers can choose 12A, and buyers spread over 180 rows, so they rarely wait for each other. The primary key `(flight_id, seat_code)` won't let you sell 12A twice, which also means you can't oversell. With a counter per class, meaning one number for tickets sold, overselling is just a limit set above the number of seats, but every booking then updates the same row.

Airlines usually do both: they sell by the counter, and use the seat map for paid seat selection and check-in. For a small system that never oversells, I would only keep the seats.

## The overbooking check fails when one booking has several people

Some customers always buy and don't show up, so a 100-seat flight may sell 110 tickets. The first version checked `booked_seats < total_seats * overbook_rate`, with a factor of 1.1. With 109 sold, a group of three books: 109 is less than 110, so they pass, and now it's 112. That check compares before adding. Test with one passenger at a time and you will never see it.

```text
sell_limit = floor(capacity × (1 + overbook_rate))
booked + q ≤ sell_limit
```

Let the database compute the limit in a column, and put the condition inside the write itself, so no other request can change the count between the check and the write:

```java
@Modifying
@Query(value = """
    UPDATE flight_inventory
    SET    booked = booked + :q
    WHERE  flight_id = :flightId AND fare_class = :fareClass
      AND  booked + :q <= sell_limit
    """, nativeQuery = true)
int reserve(long flightId, String fareClass, int q);

// sell_limit is a generated column: GENERATED ALWAYS AS (floor(capacity * (1 + overbook_rate))) STORED
// CHECK (booked <= sell_limit) is the last safety net
// reserve(flight, "Y", 3) with booked = 109, sell_limit = 110 -> 0 rows: rejected
```

A return value of 0 means there is no room for that group. Whether to offer them the one ticket that is left is a question for the business side, and the answer is usually no. What happens when many people book at once continues in [part 2](https://steelreed.com/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi/).

## Create indexes for flight search and free-seat counts

The most frequent query searches flights by route and date, so the index is `(departure_airport, arrival_airport, departure_time)`: the two columns compared for equality come first, the one searched by range comes last. For counting free seats, use an index that holds only free seats, `WHERE status = 'AVAILABLE'`; the fuller the flight, the smaller it gets. The job that releases expired holds has a similar one on `held_until`.

PostgreSQL doesn't create indexes for foreign keys. Forget one on a large child table and every deleted parent row scans the whole child.

## Exercises

### Exercise 1: Store a ticket with connecting flights

A passenger flies from Hanoi to Da Nang and on to Phu Quoc, two flights on one ticket. The AI suggests adding a `connecting_flight_id` column to `booking_direction`. Write the relationship sentences in both directions, then say whether you accept.

::::deep[Solution to Exercise 1]
A direction has one or more segments, and a segment belongs to exactly one direction. A segment uses one flight, and a flight is a segment of many bookings.

The first sentence says "or more", but `connecting_flight_id` can hold only one, so the first three-leg trip breaks it. It is the `return_flight_id` mistake from the start of this post all over again. Add a `booking_segment (bd_id, seq_no, flight_id)` table, where `seq_no` is the order of the legs, and move seat holds down to the segment, because the passenger sits in a different seat on each flight.
::::

## Useful phrases for interviews

- "Before drawing the ER diagram, I write every relationship as a sentence and read it in both directions."
- "A flight has two separate relationships with airports, so it gets two foreign keys."
- "The core decision is whether seat inventory is one row per seat or a counter per class, and it depends on whether customers pick seats at booking time."
- "With a counter, overbooking is just a sell limit above capacity; with per-seat rows it's impossible by construction."
- "I'd put the overbooking rule in the UPDATE's WHERE clause, so the check and the write are atomic."
- "The sell limit is a generated column with a CHECK constraint as a safety net."
- "I design indexes from the queries: equality columns first, the range column last."
- "On PostgreSQL I index foreign keys explicitly, because unlike InnoDB it doesn't do it for me."
