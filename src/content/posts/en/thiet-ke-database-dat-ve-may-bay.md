---
title: "Designing an airline booking database: relationships, seat inventory and overbooking"
description: "Airline data-model case study, part 1: writing relationships as sentences, the ER model, evolving v1 into v2, reference data, per-seat rows versus a counter for seat inventory, the correct overbooking formula, and indexes for the main queries."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [data-modeling, er-diagram, seat-inventory, overbooking, composite-index]
---

> **Airline booking database** series: **1. Flights, seats and overbooking** · [2. Holding seats under concurrency](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · [3. Bookings, ledger and history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su)

Selling airline tickets packs most of the hard parts of data modelling into one small domain: reference data, scarce seats, selling more seats than exist, money and audit. This post goes from v1 to v2 and fixes a few common mistakes; the SQL runs on PostgreSQL 16 (the MySQL 8.4 differences were run too). Read first: [normalization](/en/posts/database-phan-2), [indexes and EXPLAIN](/en/posts/database-phan-3), [transactions and locking](/en/posts/transaction-isolation-locking).

:::summary
```mermaid
erDiagram
    AIRPORT ||--o{ FLIGHT : "departs / arrives"
    AIRCRAFT ||--o{ FLIGHT : "flies"
    AIRCRAFT ||--o{ SEAT : "has"
    FLIGHT ||--o{ SEAT_AVAILABILITY : "per seat"
    FLIGHT ||--o{ FLIGHT_INVENTORY : "counter per class"
```

- Each relationship is a sentence with **cardinality**, read **both ways**; one relationship, one column.
- Store flight times as **absolute instants** (`timestamptz`), with the IANA zone on the airport table.
- **One row per seat** (seat selection) or **a counter per class** (overbooking possible, one hot row); real airlines combine both.
- **Overbooking**: accept `q` seats when `booked + q ≤ sell_limit`, right in the `UPDATE`'s `WHERE`.
- Indexes follow queries; PostgreSQL **doesn't index foreign keys automatically**.

**Read on if:** you are about to draw an ERD for a booking system, or review a schema an AI proposed.
:::

::::sheet
### Write relationships as sentences
Turn each relationship into a sentence with its **cardinality** (one or many) and read it **both ways**. The reverse direction is where mistakes show.

- "A flight has many bookings": sounds right
- "A booking belongs to one flight?": wrong for round trips
- A sentence needing "it depends": add a junction table
- A flight has two foreign keys to airport: departure and arrival

### Reference data
Airports, aircraft, seats, flights: rarely change, easy to cache. A natural key for airports (IATA code), a **surrogate key** for flights, CHECKs for cheap invariants.

| Decision | Why |
| --- | --- |
| `airport_code char(3)` as key | Short, stable, universally understood |
| `flight_id` identity | Flight numbers repeat daily |
| Times as `timestamptz` | Routes cross time zones |
| `CHECK (arrival_time > departure_time)` | Blocks input bugs, almost free |

### Seat inventory: seats or counters
The central decision. **One row per seat** gives seat choice and no double-selling; **a counter per class** allows overbooking but creates a hot row.

| | One row per seat | Counter per class |
| --- | --- | --- |
| Seat choice | Built in | Assigned in a later step |
| Contention | Spread over many rows | One hot row |
| Overbooking | Impossible | Natural |

### Overbooking done right
Airlines oversell because some passengers never show. The limit is `floor(capacity × (1 + rate))`, and you add the new request **before** comparing.

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId
  AND  fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 rows: nothing left to sell
```

### Indexes start from queries
Start from the query, not the table. **Equality** columns first, the **range** column last; partial indexes for free and held seats.

```mermaid
flowchart TD
  Q["Find flights by route, date"] --> I["(departure_airport, arrival_airport, departure_time)"]
  S["Count free seats"] --> P["Partial WHERE status = 'AVAILABLE'"]
  H["Job releasing expired holds"] --> J["Partial (held_until) WHERE status = 'HELD'"]
```

### Remember
- Read every relationship both ways before drawing it.
- Store absolute instants; IANA time zones go on the airport table.
- Real airlines combine: sell by counter, seat map for seat choice.
- `sell_limit` is a generated column; `CHECK (booked <= sell_limit)` is the last net.
### Interview points
- Why aren't passengers a column? → A column can't hold a list; breaks 1NF.
- Seat rows or counters? → Seat choice needs rows, overbooking needs counters.
- Reviewing `booked < total × rate`? → Compares before adding; groups oversell.
### Common mistakes
- Flight times as `timestamp without time zone` in local time.
- Forgetting PostgreSQL doesn't index foreign keys: deleting a parent scans the child.
- Locking in booking 1–N flight, which breaks with round trips.
::::

## 1. The problem

A 100-seat flight, 10% overbooking. Version 1 accepts a booking when `booked_seats < total_seats * overbook_rate`. With 109 sold, a group of 3 gets through: **112 tickets sold** against a limit of 110.

## 2. Key idea

~400 flights/day × ~180 seats is ~26 million seat rows a year. Write load is modest, but at peak it **piles onto a few rows** of one flight.

Write relationships as sentences before drawing. "A flight has many bookings" sounds right; read backwards, "a booking belongs to one flight" is wrong for round trips. A sentence that needs "it depends" signals a junction table (`booking_direction`).

| Common mistake | Fix |
| --- | --- |
| Repeated columns `departure_flight_id`, `return_flight_id` + `type` | a `booking_direction` table, one row per direction |
| A `passengers` column holding a list | a `booking_passenger` table (1NF) |
| Bookings referencing the current price table | **snapshot** the price onto the booking at purchase |
| Local flight times | `timestamptz`; Hanoi → Tokyo stored locally gives a 7-hour flight instead of 5 |

### 2.1 Availability: one row per seat or a counter?

| Criterion | One row per seat | Counter per flight and class |
| --- | --- | --- |
| Choosing a specific seat | built in | needs a separate seat-assignment step |
| Peak contention | spread over ~180 rows | piled onto **one hot row** |
| Overbooking | no: the primary key forbids selling 12A twice | natural: `sell_limit > capacity` |
| Use when | seats are chosen at booking, no overbooking | selling by class, with overbooking |

Real airlines **combine** them: sell from the counter, use the seat map for paid seat selection and check-in.

### 2.2 The correct overbooking formula

```text
sell_limit = floor(capacity × (1 + overbook_rate))
accept q seats  ⇔  booked + q ≤ sell_limit
```

The v1 formula is wrong either way you read it: with rate 0.1 it sells only 10 seats; with rate 1.1 it compares **before** adding, so the group slips through.

## 3. In Java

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

Other languages: the `UPDATE` is identical.

::::deep[Indexes for the main queries]
| Query | Index |
| --- | --- |
| Search flights by route and date | `flight (departure_airport, arrival_airport, departure_time)`: equality first, range last |
| Count free seats per class, auto-assign | partial `(flight_id, fare_class, seat_code) WHERE status = 'AVAILABLE'` |
| Job releasing expired holds | partial `(held_until) WHERE status = 'HELD'` |
| A user's bookings, newest first | `booking (user_id, created_at DESC)` |

Partial indexes are small and fast, but each status change moves the row in or out of the index and loses HOT updates; for bookings the cost is small. Index every foreign key used by queries or deletes yourself.
::::

## 4. Working with AI

**Give the AI:** DDL from your list of relationship sentences, sample data, `EXPLAIN` for the main queries.

**Check in AI-written code:**

- [ ] Every relationship reads correctly both ways; no repeated columns like `flight_1_id`, `flight_2_id`.
- [ ] Flight times are `timestamptz`; airports carry an IANA `time_zone`.
- [ ] Overbooking is checked in the `UPDATE`'s `WHERE`, using `booked + q`.
- [ ] CHECKs exist: origin ≠ destination, arrival after departure, `booked <= sell_limit`.

## 5. Exercises

### Exercise 1: Connecting flights

A passenger flies Hanoi → Da Nang → Phu Quoc on two flights with one itinerary ticket. The AI suggests adding a `connecting_flight_id` column to `booking_direction`. Write the relationship sentences both ways and give the right design.

::::deep[Solution to Exercise 1]
- "A direction has one or more **segments**"; "a segment belongs to exactly one direction": 1–N.
- "A segment uses exactly one flight"; "a flight is a segment of many bookings": N–1.

A `connecting_flight_id` column breaks at the first three-leg trip. Add a `booking_segment (bd_id, seq_no, flight_id)` table and move seat holds and coupons to the segment level.
::::

### Exercise 2: A group of 3

168 economy seats, 5% overbooking, 175 sold. A group of 3 books. What do the v1 formula (factor 1.05) and the correct one return?

::::deep[Solution to Exercise 2]
`sell_limit = floor(168 × 1.05) = 176`. V1 checks `175 < 176.4`: true, selling 178, 2 over. The correct formula checks `175 + 3 ≤ 176`: false, rejected; the `UPDATE` returns 0 rows. Partially accepting a group is a product decision (usually no).
::::

## Summary

- Write relationships as sentences and read both ways before drawing.
- Store flight times as absolute instants, zones on the airport table.
- One row per seat or a counter: real airlines combine both.
- Overbooking: `booked + q ≤ floor(capacity × (1 + rate))` in the `UPDATE`'s `WHERE`.
- PostgreSQL doesn't index foreign keys automatically.

Read more: [Holding seats under concurrent booking](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

## Useful phrases for interviews

- "Before drawing the ER diagram, I write every relationship as a sentence and read it in both directions."
- "A flight has two separate relationships with airports, so it gets two foreign keys."
- "The core decision is whether seat inventory is one row per seat or a counter per class, and it depends on whether customers pick seats at booking time."
- "With a counter, overbooking is just a sell limit above capacity; with per-seat rows it's impossible by construction."
- "I'd put the overbooking rule in the UPDATE's WHERE clause, so the check and the write are atomic."
- "The sell limit is a generated column with a CHECK constraint as a safety net."
- "I design indexes from the queries: equality columns first, the range column last."
- "On PostgreSQL I index foreign keys explicitly, because unlike InnoDB it doesn't do it for me."
