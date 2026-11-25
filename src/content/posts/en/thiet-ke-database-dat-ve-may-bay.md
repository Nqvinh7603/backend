---
title: "Designing an airline booking database: relationships, seat inventory and overbooking"
description: "Airline data-model case study, part 1: writing relationships as sentences, the ER model, evolving v1 into v2, reference data, per-seat rows versus a counter for seat inventory, the correct overbooking formula, and indexes for the main queries."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [data-modeling, er-diagram, seat-inventory, overbooking, composite-index]
---

> **Airline booking database** series: **1. Flights, seats and overbooking** · [2. Holding seats under concurrency](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · [3. Bookings, ledger and history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su)

Selling airline tickets packs most of the hard parts of data modelling into one small domain: reference data, scarce seats, selling more seats than exist, money and audit. This post goes from v1 to v2 and fixes a few common mistakes; the SQL runs on PostgreSQL 16 (the MySQL 8.4 differences were run too). Read first: [normalization](/en/posts/database-phan-2), [indexes and EXPLAIN](/en/posts/database-phan-3), [transactions and locking](/en/posts/transaction-isolation-locking).

:::summary
- Write each relationship as a sentence with its cardinality, read **both ways**; one relationship, one column.
- Store flight times as absolute instants (`timestamptz`/UTC), the IANA zone on the airport table.
- One row per seat (seat selection) or a counter per class (overbooking works, one hot row); real airlines combine both.
- Overbooking: accept `q` seats when `booked + q ≤ sell_limit`, right in the `UPDATE`'s `WHERE`.
- Design indexes from queries; PostgreSQL doesn't index foreign keys for you.

**Picture it:** a counter is a standing-room booth that only counts heads; one row per seat is a theatre with a seating chart, where no seat sells twice.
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

## 1. The problem and some numbers

**Key idea:** total write load is modest, but at peak it **piles onto a few rows** of one flight.

Assumed numbers for a mid-sized domestic airline:

| Quantity | Assumed | Consequence |
| --- | --- | --- |
| Flights per day | ~400 | 146,000 flights a year, small reference data |
| Seats per flight | ~180 (A321) | ~26 million seat rows a year |
| Look-to-book ratio | 100:1 or more | Search is the hot read path, cache it |
| Tết peak | a few hundred people targeting one flight | Contention concentrates on **one flight** |

::::deep[Functional requirements and what the numbers mean]
The system must: search flights, show the seat map, book one-way or round trip for several passengers, pick seats (or auto-assign), pay, issue tickets, cancel and refund. Reference data is small; the ~26 million rows a year belong to the per-flight seat table. Booking is the write path that must be correct. Contention concentrates on one flight, not the whole system, so the seat inventory design has to account for that.
::::

## 2. Write relationships as sentences before drawing

**Key idea:** write each relationship as a sentence with its **cardinality** ("one" or "many"), read it both ways; draw the line only when both are true.

- **One relationship, one column:** a flight has two foreign keys to airports (departure, arrival).
- **The reverse exposes bugs:** "a booking belongs to one flight" breaks on round trips.

:::pitfall[Reading a relationship in one direction only gets the cardinality wrong]{level=mid}
Any sentence that needs "it depends" or "usually" is a sign you need a junction table.
:::

::::deep[Two-way relationship sentences for the whole model]
Sentence pattern: subject + verb + object + cardinality. Collapsing into "a flight relates to airports" loses information. v1 said "a flight has many bookings, a booking belongs to one flight"; a round-trip booking belongs to **two** flights.

"A flight has many bookings" sounds right, so it's tempting to settle on 1–N with a `flight_id` column on booking; read backwards, it breaks for round trips and connecting itineraries. Settling early leads to repeated columns like `departure_flight_id`, `return_flight_id` plus a `type` flag saying which ones mean something. Always write both "how many B does one A have" and "how many A does one B have".

| Forward sentence | Reverse sentence | Conclusion |
| --- | --- | --- |
| An airport has many **departing** flights | A flight has exactly one departure airport | 1–N via `departure_airport` |
| An airport has many **arriving** flights | A flight has exactly one arrival airport | A second 1–N via `arrival_airport` |
| An aircraft model is used by many flights | A flight uses one aircraft model | 1–N |
| An aircraft model has many seats | A seat belongs to one aircraft model | 1–N, key `(aircraft_code, seat_code)` |
| A booking has many passengers | A passenger can appear in many bookings | N–N via `booking_passenger` |
| A booking has one or two directions | A direction belongs to one booking | 1–N via `booking_direction` |
| A direction has many tickets (one per passenger) | A ticket belongs to one direction of one booking | 1–N |
| A booking has many money transactions (pay, refund) | A transaction belongs to one booking | 1–N |
::::

## 3. Conceptual ER model

**Key idea:** the top half (airports, aircraft, seats, flights, fares, seat inventory) is this post; the bottom half (booking, money lines, tickets, ledger) is [part 3](/en/posts/dat-ve-may-bay-booking-ledger-lich-su).

```mermaid
erDiagram
    AIRPORT ||--o{ FLIGHT : "departs from"
    AIRPORT ||--o{ FLIGHT : "arrives at"
    AIRCRAFT ||--o{ FLIGHT : "operates"
    AIRCRAFT ||--|{ SEAT : "has seat map"
    FLIGHT ||--|{ SEAT_AVAILABILITY : "state of each seat"
    FLIGHT ||--|{ FARE : "price per class"
    BOOKING ||--|{ BOOKING_DIRECTION : "away/return"
    FLIGHT ||--o{ BOOKING_DIRECTION : "is booked on"
    BOOKING_DIRECTION ||--|{ BOOKING_LINE : "money lines"
    BOOKING_DIRECTION ||--o{ TICKET : "issues"
    PASSENGER ||--o{ TICKET : "travels on"
    BOOKING ||--o{ BOOKING_PASSENGER : ""
    PASSENGER ||--o{ BOOKING_PASSENGER : ""
    BOOKING ||--o{ LEDGER_TRANSACTION : "payments, refunds"
    LEDGER_TRANSACTION ||--|{ ENTRY : "entries"
```

::::deep[The other parts of the series]
[Part 2](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) covers holding seats when many people book at once, [part 3](/en/posts/dat-ve-may-bay-booking-ledger-lich-su) covers bookings, tickets, double-entry money and history; the general process is in [The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template).
::::

## 4. From v1 to v2: what changed and why

**Key idea:** v1 still "thinks in screens" (repeated columns, a column holding a list, overwrites); v2 splits tables, snapshots the price at purchase and adds history.

| Where | v1 | v2 | Why |
| --- | --- | --- | --- |
| Flights in a booking | `departure_flight_id`, `destination_flight_id` + `type` | A `booking_direction` table | Removes repeated columns |
| Passengers | A `passengers` column | A `booking_passenger` table | Violates 1NF |
| Price | `pricing(flight_id, seat_class, price, date)` | **Snapshotted** into money lines at booking | A booking keeps its sale price |
| Time columns | `departure_date`, `destination_date` | `departure_time`, `arrival_time` | You need a time, not just a date |
| Money | `transaction(amount, method, fee)` | Debit/credit accounts + an `entry` table | Double-entry |
| Changing a booking | Overwrite | `version` + `booking_history` | Optimistic locking, history |

:::pitfall[Storing flight times without a time zone breaks routes that cross zones]{level=mid}
Store absolute instants (`timestamptz`), keep the IANA zone on the airport table, and convert to local time only for display.
:::

::::deep[v1 to v2 details and the Hanoi–Tokyo example]
- `booking_direction`: one row per direction, replacing the one-way/round-trip `type`; each direction has its own money, tickets and refunds.
- One column can't hold a list. In v2 the price lives with the seat or fare class; prices change over time.
- "destination" is a place, not a time.
- Money in v2: `transaction` with debit/credit accounts, auditable.
- A Hanoi–Tokyo flight leaves at 08:00 Hanoi time (UTC+7) and lands at 15:00 Tokyo time (UTC+9). Store both as `timestamp without time zone` (or MySQL `DATETIME`) in local time and `arrival_time - departure_time` gives 7 hours instead of 5. A "lands after it departs" CHECK can fail for westbound flights.
- In MySQL, store UTC in a `DATETIME`. Example IANA zones: `Asia/Ho_Chi_Minh`, `Asia/Tokyo`.
::::

## 5. Reference data: airports, aircraft, seats, flights

**Key idea:** reference data is small and caches well; what matters is the choice of keys and the CHECKs.

| Decision | Why |
| --- | --- |
| IATA code as the airport primary key | Short, stable, universally understood |
| Identity `flight_id` + `UNIQUE (flight_no, departure_time)` | The flight number repeats daily |
| CHECK departure ≠ arrival airport, landing after take-off | Blocks data-entry bugs at almost no cost |
| Status as text with a CHECK | Easy to debug ([Enums in the database and the API](/en/posts/enum-trong-database-va-api)) |

:::til[A seat map belongs to a cabin configuration, not to an individual aircraft or a flight]{level=senior}
Two A321s with the same cabin configuration share a seat map, so `seat` is keyed by `aircraft_code`.
:::

::::deep[SQL: airport, aircraft, seat, flight, fare tables]
Reference data rarely changes and is used for lookups.


```sql
CREATE TABLE airport (
  airport_code char(3) PRIMARY KEY,          -- IATA code: HAN, SGN, DAD
  name         text NOT NULL,
  time_zone    text NOT NULL                 -- IANA, used to show local times
);

CREATE TABLE aircraft (
  aircraft_code text PRIMARY KEY,            -- model / cabin configuration: 'A321'
  name          text NOT NULL,
  status        text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'RETIRED'))
);

CREATE TABLE seat (                          -- seat map per aircraft model
  aircraft_code text NOT NULL REFERENCES aircraft,
  seat_code     text NOT NULL,               -- '12A'
  fare_class    text NOT NULL CHECK (fare_class IN ('ECONOMY', 'BUSINESS')),
  position      text NOT NULL CHECK (position IN ('WINDOW', 'MIDDLE', 'AISLE')),
  PRIMARY KEY (aircraft_code, seat_code)
);

CREATE TABLE flight (
  flight_id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  flight_no         text        NOT NULL,    -- 'VN213'
  aircraft_code     text        NOT NULL REFERENCES aircraft,
  departure_airport char(3)     NOT NULL REFERENCES airport,
  arrival_airport   char(3)     NOT NULL REFERENCES airport,
  departure_time    timestamptz NOT NULL,
  arrival_time      timestamptz NOT NULL,
  status            text        NOT NULL DEFAULT 'SCHEDULED'
                    CHECK (status IN ('SCHEDULED', 'DELAYED', 'DEPARTED', 'ARRIVED', 'CANCELLED')),
  CHECK (departure_airport <> arrival_airport),
  CHECK (arrival_time > departure_time),
  UNIQUE (flight_no, departure_time)         -- same flight number every day, different departure time
);

CREATE TABLE fare (                          -- current price per class
  flight_id    bigint  NOT NULL REFERENCES flight,
  fare_class   text    NOT NULL,
  price_amount bigint  NOT NULL CHECK (price_amount > 0),   -- VND, smallest unit
  currency     char(3) NOT NULL DEFAULT 'VND',
  PRIMARY KEY (flight_id, fare_class)
);
```

- `UNIQUE (flight_no, departure_time)` blocks duplicate entries. Text statuses are also easy to read in reports.
- `aircraft_code` is a model or configuration, not each airframe's registration (like VN-A601). Real systems separate three concepts: the aircraft model, the cabin configuration (seats per class, which rows are exit rows) and the actual airframe used in operations.
- When the airline does an **equipment swap** to a configuration with fewer seats, some seats already sold stop existing and passengers must be re-seated. Allowing a flight's `aircraft_code` to change, with a re-seating procedure, is the difference between a demo and a system that can run.
::::

## 6. Seat inventory: one row per seat or a counter

**Key idea:** the central decision both v1 and v2 leave open: seats picked at booking and no overbooking means one row per seat; otherwise a counter is much simpler.

**Option A, one row per seat per flight:**

```sql
CREATE TABLE seat_availability (
  flight_id   bigint      NOT NULL REFERENCES flight,
  seat_code   text        NOT NULL,
  fare_class  text        NOT NULL,
  status      text        NOT NULL DEFAULT 'AVAILABLE'
              CHECK (status IN ('AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED')),
  booking_id  bigint,                         -- foreign key to booking, added in part 3
  held_until  timestamptz,                    -- hold expiry while waiting for payment
  PRIMARY KEY (flight_id, seat_code),
  CHECK ((status IN ('HELD', 'BOOKED')) = (booking_id IS NOT NULL)),
  CHECK ((status = 'HELD') = (held_until IS NOT NULL))
);
-- generate rows when a flight opens for sale: one row per seat in the model's seat map
INSERT INTO seat_availability (flight_id, seat_code, fare_class)
SELECT f.flight_id, s.seat_code, s.fare_class
FROM flight f JOIN seat s USING (aircraft_code)
WHERE f.flight_id = :newFlightId;
```

The last two CHECKs block seats "sold to nobody".

**Option B, one counter per flight per class:**

```sql
CREATE TABLE flight_inventory (
  flight_id     bigint       NOT NULL REFERENCES flight,
  fare_class    text         NOT NULL,
  capacity      int          NOT NULL CHECK (capacity > 0),
  overbook_rate numeric(4,3) NOT NULL DEFAULT 0 CHECK (overbook_rate BETWEEN 0 AND 0.2),
  sell_limit    int GENERATED ALWAYS AS (floor(capacity * (1 + overbook_rate))::int) STORED,
  booked        int          NOT NULL DEFAULT 0 CHECK (booked >= 0),
  PRIMARY KEY (flight_id, fare_class),
  CHECK (booked <= sell_limit)
);
```

:::tradeoff[Seat inventory as one row per seat or as a counter]{level=senior}
| Criterion | One row per seat | Counter per flight and class |
| --- | --- | --- |
| Row count | ~180 per flight | 2–3 per flight |
| Contention at peak | Spread over many rows | Concentrated on **one hot row** |
| Overbooking | Impossible: you can't sell seat 12A twice | Natural: `sell_limit > capacity` |

Real airlines **combine both**: sell against a counter, use the seat map for paid seat selection and check-in.
:::

::::deep[Full comparison of the two seat inventory options]
Option A's two CHECKs: a held or booked seat must know its booking (`booking_id`), and a held seat must have an expiry. Without them, a bug that forgets to set `booking_id` creates seats "sold to nobody".

| Criterion | One row per seat | One counter per flight and class |
| --- | --- | --- |
| Picking a specific seat | Built in: each seat has its own status | No, seats are assigned in a separate step |
| Rows per year | ~26 million a year at 400 flights a day | Small |
| Contention | Two people booking different seats don't block each other | Every booking on the flight queues on the same lock |
| Counting free seats | Indexed `count(*)`, cheap but not free | Read one row |
| "No seat sold twice" invariant | Guaranteed by the primary key `(flight_id, seat_code)` | Not applicable |

A per-class counter allows overbooking and handles load well. The throughput ceiling of that hot row and how to hold inventory safely in both options are the subject of [part 2](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi).
::::

## 7. Overbooking: the correct formula

**Key idea:** airlines oversell because some passengers never show up (no-shows); the limit is `floor(capacity × (1 + rate))`, and you add the new booking **before** comparing.

The v1 brief: 100 seats, overbook by 10%, accept if `booked_seats < total_seats * overbook_rate`. Wrong under either reading:

| Rate read as | Condition | Result |
| --- | --- | --- |
| `overbook_rate = 0.1` | `booked < 10` | Sells only 10 seats |
| `overbook_rate = 1.1` | `booked < 110`, checked **before** adding | `booked = 109`, a group of 3 gets in: sells 112 |

```text
sell_limit = floor(capacity × (1 + overbook_rate))
accept a booking of q seats  ⇔  booked + q ≤ sell_limit
```

Put it into the UPDATE so checking and writing are **one atomic operation**:

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 rows: nothing left to sell. 1 row: q seats are held.
```

`sell_limit` is a generated column, so the formula lives in one place; `CHECK (booked <= sell_limit)` is the last net.

:::pitfall[The common overbooking formula sells the wrong number of seats]{level=mid}
The correct rule is `booked + q ≤ floor(capacity × (1 + rate))`, right in the UPDATE's `WHERE`.
:::

::::deep[Overbooking follow-ups: the rate, the model, lowering the rate]
Full formula: `sell_limit = floor(capacity × (1 + rate))`; the original formula checks **before** adding, so it oversells. Atomic means nothing can slip in between the check and the write. A generated column is computed by the database from other columns, so nobody forgets to apply the formula elsewhere in the code; the CHECK catches an UPDATE written wrong. With rate 1.1 and 109 sold, the result of 112 is past the 110 limit; with rate 0.1 a 100-seat flight sells only 10.

Follow-ups a senior interviewer tends to ask:

- **The rate is not a constant.** It's estimated from no-show statistics by route, time of day and season, and is usually zero for business class. Store it per flight and class (like `flight_inventory.overbook_rate`) so revenue management can tune it.
- **Overbooking only makes sense with a counter.** With one row per seat, the primary key `(flight_id, seat_code)` forbids selling a seat twice; overbooked passengers have no seat until check-in.
- **Lowering the rate after sales** can push `sell_limit` below `booked`, and `UPDATE ... SET overbook_rate = ...` is rejected by the CHECK. That's the right behaviour (no silent nonsense state), but it needs a procedure: only allow lowering down to `booked`, or close the flight for sale.
::::

## 8. Indexes for the main queries

**Key idea:** design indexes from the queries; partial indexes (holding only rows that match a condition) cover free seats and held seats.

| Query | Index | Note |
| --- | --- | --- |
| Search flights by route, date | `flight (departure_airport, arrival_airport, departure_time)` | Equality first, range last |
| Seat map | Primary key `(flight_id, seat_code)` | Already there |
| Count free seats per class | Partial `(flight_id, fare_class, seat_code) WHERE status = 'AVAILABLE'` | Index Only Scan |
| Auto-assign seats (`SKIP LOCKED`, [part 2](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)) | The same partial index | No Sort |
| Release expired holds | Partial `(held_until) WHERE status = 'HELD'` | Tiny |
| Price | Primary key of `fare` | Already there |

:::pitfall[PostgreSQL does not create indexes on foreign key columns]{level=mid}
Deleting a parent row scans the whole child table; index every foreign key that a query or delete goes through.
:::

:::tradeoff[A partial index on status: small and fast, but you pay on writes]{level=senior}
Each status change moves the row into or out of the index, so you lose HOT updates; for booking traffic the cost is small.
:::

::::deep[Plans on 6,480 flights and 1.17 million seat rows, partitioning and the cost of indexes]
The auto-assign index is already ordered by `seat_code`, so no Sort; the free-seat index is small. The expired-hold index contains only held seats.


```text
-- Search HAN → SGN flights for one day
Nested Loop (actual rows=12)
  -> Bitmap Heap Scan on flight f (actual rows=12)
       -> Bitmap Index Scan on flight_route_time_idx
            Index Cond: departure_airport = 'HAN' AND arrival_airport = 'SGN'
                        AND departure_time >= ... AND departure_time < ...
  -> Index Scan using fare_pkey on fare fa (actual rows=1 loops=12)

-- Count free seats on one flight
GroupAggregate (actual rows=2)
  -> Index Only Scan using seat_avail_free_idx on seat_availability (actual rows=180)
       Index Cond: flight_id = 100
       Heap Fetches: 0
```

The flight search still has a Sort on `departure_time` because the planner picked a bitmap scan (a bitmap doesn't preserve index order); for 12 rows it's not worth worrying about. How to read each line of a plan is in [the hands-on EXPLAIN ANALYZE post](/en/posts/explain-analyze-postgres-thuc-hanh).

Long-term size: the per-flight seat table grows by ~26 million rows a year and is almost read-only once the flight has departed. You can partition it by departure month (add a `departure_date` column as the partition key) and detach or archive old partitions; see [joins and partitioning](/en/posts/join-algorithm-va-partition) and [deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan).

**Foreign keys:** MySQL InnoDB creates an index on a foreign key column if there isn't one; PostgreSQL doesn't. Deleting or re-keying a parent row (a flight, a booking) makes PostgreSQL scan the whole child table to check the constraint; joins along foreign keys (tickets of a booking, money lines of a direction) run as Seq Scans. List unindexed foreign keys by comparing `pg_constraint` with `pg_index`.

**Partial index:** `WHERE status = 'AVAILABLE'` holds only free seats, so the index shrinks as the flight fills up and suits counting free seats and auto-assignment. A HOT update is an update that skips the indexes; losing it creates more dead tuples for VACUUM. For booking traffic (each seat changes status a few times) the cost is small; for a job queue flipping status thousands of times a second, measure it and watch `n_dead_tup` and autovacuum frequency. MySQL has no partial indexes, so use a composite index starting with `(flight_id, status)`.
::::

## Exercises

### Exercise 1: Relationship sentences for a connecting itinerary

Task: a passenger flies Hanoi → Da Nang → Phu Quoc on two flights under one itinerary. Write the relationship sentences (both directions) and say which table in the design must change.

::::deep[Solution to Exercise 1: add a segment level]
- "A direction consists of one or more **segments**"; "a segment belongs to exactly one direction". 1–N.
- "A segment uses exactly one flight"; "a flight is a segment of many bookings". N–1.
- "A ticket has many coupons, one per segment"; "a coupon belongs to one ticket".

Design change: `booking_direction.flight_id` is no longer enough; add `booking_segment (bd_id, seq_no, flight_id)` and move seat holds and coupon issuing to the segment level. That's also why a 0/1 `direction` column doesn't stretch to multi-city itineraries (discussed in [part 3](/en/posts/dat-ve-may-bay-booking-ledger-lich-su)).
::::

### Exercise 2: Design indexes for the booking schema

Task: propose indexes for the five queries below and explain them.

- (a) Search flights by route and date.
- (b) Free seats on a flight per class.
- (c) A user's bookings, newest first.
- (d) The passenger list of a flight.
- (e) Pending-payment bookings that have expired.

::::deep[Solution to Exercise 2: indexes for the five queries]
| Query | Index |
| --- | --- |
| (a) | `flight (departure_airport, arrival_airport, departure_time)`; equality first, range last |
| (b) | Partial `seat_availability (flight_id, fare_class, seat_code) WHERE status = 'AVAILABLE'` |
| (c) | `booking (user_id, created_at DESC)`; the first page needs no Sort |
| (d) | `ticket (flight_id)`, or reuse the unique `(flight_id, seat_code)` index if every ticket has a seat |
| (e) | Partial `booking (expires_at) WHERE status = 'PENDING_PAYMENT'` |

Also: index every foreign key that queries go through (PostgreSQL doesn't do it for you), and verify with `EXPLAIN (ANALYZE, BUFFERS)` on realistically sized data, not a 10-row table. Parts (c), (d) and (e) use the tables in [part 3](/en/posts/dat-ve-may-bay-booking-ledger-lich-su).
::::

### Exercise 3: Groups and overbooking

Task: a flight has 168 economy seats, a 5% overbooking rate, and 175 sold. A group of 3 books. What happens with the v1 formula and with the correct one? Write the SQL.

::::deep[Solution to Exercise 3: 175 + 3 against 176]
`sell_limit = floor(168 × 1.05) = 176`. The v1 formula read as a 1.05 multiplier checks `175 < 176.4`, which is true, and sells to 178, two over. The correct formula checks `175 + 3 ≤ 176`, which is false: rejected.

The SQL is the UPDATE from section 7 with `:q = 3`, returning 0 rows. Selling part of the group is a product decision (usually not: groups want to travel together).
::::

## Remember

- [ ] Write two-way relationship sentences and spot when a junction table is needed.
- [ ] Store flight times as absolute instants, not local time.
- [ ] Choose between one row per seat and a counter; real airlines combine both.
- [ ] Write the atomic overbooking UPDATE and point out the bug in `booked < total × rate`.
- [ ] `sell_limit` is a generated column, `CHECK (booked <= sell_limit)` the last net.
- [ ] Design indexes from queries; PostgreSQL doesn't index foreign keys for you.

## Useful phrases for interviews

- "Before drawing the ER diagram, I write every relationship as a sentence and read it in both directions."
- "A flight has two separate relationships with airports, so it gets two foreign keys."
- "The core decision is whether seat inventory is one row per seat or a counter per class, and it depends on whether customers pick seats at booking time."
- "With a counter, overbooking is just a sell limit above capacity; with per-seat rows it's impossible by construction."
- "I'd put the overbooking rule in the UPDATE's WHERE clause, so the check and the write are atomic."
- "The sell limit is a generated column with a CHECK constraint as a safety net."
- "I design indexes from the queries: equality columns first, the range column last."
- "On PostgreSQL I index foreign keys explicitly, because unlike InnoDB it doesn't do it for me."
