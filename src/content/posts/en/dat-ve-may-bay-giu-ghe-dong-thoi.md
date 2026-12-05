---
title: "Airline booking: holding seats correctly when many people book at once"
description: "Airline case study, part 2: why check-then-act oversells, conditional updates for a counter and the throughput ceiling of a hot row, SKIP LOCKED for auto-assignment and its false sold-out trap, deadlocks when customers pick seats and how to lock in a fixed order, hold expiry, Spring Boot 3 code and MySQL 8 differences."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [seat-hold, conditional-update, skip-locked, deadlock, hot-row]
---

> **Airline booking database** series: [1. Flights, seats and overbooking](/en/posts/thiet-ke-database-dat-ve-may-bay) · **2. Holding seats under concurrency** · [3. Bookings, ledger and history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su)

:::summary
```mermaid
flowchart TD
  Q{"Inventory model?"} -->|"counter"| U["Conditional UPDATE + row count"]
  Q -->|"auto-assigned seats"| S["FOR UPDATE SKIP LOCKED"]
  Q -->|"customer picks seats"| O["ORDER BY seat_code FOR UPDATE"]
  U -.-> H["Hot row: max ≈ 1/lock hold time"]
  S -.->|trap| RC["Got too few? Recount without locks"]
```

- Check-then-act oversells even inside `@Transactional`; use `UPDATE ... WHERE booked + :q <= sell_limit` and count rows.
- Hot row: max throughput ≈ 1 / lock hold time. Holding 2 ms ≈ 500 bookings/s; holding 200 ms leaves 5.
- Auto-assigned seats: `FOR UPDATE SKIP LOCKED`; if you get too few, recount without locks before saying sold out.
- Customer-picked seats: lock every seat in one `ORDER BY seat_code FOR UPDATE` statement.
- Three layers of defense: application, schema, reconciliation; Redis only absorbs load.

**Read on if:** hundreds of people book the same flight, slot or room at once in your system.
:::

::::sheet
### Why read-then-write oversells
**Check-then-act** (read, check in Java, then write): two requests both read 175, both pass the `if`, both write 176. `@Transactional` can't save it, because a plain SELECT **takes no lock**.

- Put the check into the write, then count rows
- Lock before reading: `SELECT ... FOR UPDATE`
- Optimistic locking with `version` when contention is low

### Counters and the hot row
One **conditional UPDATE** is enough: 0 rows means sold out, 1 row means held. All bookings queue on one row lock, so the ceiling is ≈ **1 / lock hold time**.

```sql
UPDATE flight_inventory
SET booked = booked + :q
WHERE flight_id = :flightId
  AND fare_class = :fareClass
  AND booked + :q <= sell_limit
RETURNING booked;
-- 2 ms lock hold ≈ 500 bookings/s
-- 200 ms lock hold ≈ 5 bookings/s
```

### Choosing by how seats are picked
For "any seat", skip locked seats; when customers pick seats, **lock all of them in one statement, in a fixed order** to avoid deadlocks.

```mermaid
flowchart TD
  A{"How are seats chosen?"} -->|only a quantity| B["Counter: conditional UPDATE"]
  A -->|system assigns| C["FOR UPDATE SKIP LOCKED"]
  A -->|customer picks seats| D["ORDER BY seat_code FOR UPDATE"]
  B --> E["Compare row count, ROLLBACK if short"]
  C --> E
  D --> E
```

### Expiring holds
A `HELD` seat has `held_until`. Use **both**: a lazy condition when holding seats, so nobody is wrongly refused, and a cleanup job every minute to keep the table tidy.

| Approach | Pro | Con |
| --- | --- | --- |
| Periodic job | Simple reads | Up to 1 minute late |
| Lazy expiry on read | Free the second it expires | Easy to forget the double condition |

### Three layers of defence
No single layer is enough, because batch jobs and manual scripts always bypass the service.

| Layer | Mechanism |
| --- | --- |
| Application | Conditional update, compare row count |
| Schema | PK `(flight_id, seat_code)`, `CHECK (booked <= sell_limit)` |
| Operations | Reconciliation queries + alerts |

### Remember
- Default to conditional updates, no prior SELECT.
- Do external calls and emails before the transaction or via outbox.
- Set `lock_timeout` so waits fail fast.
- Redis only shields load; the DB has the final say.
### Interview points
- How do you prevent double booking? → Condition in the UPDATE's WHERE, check row count.
- When to use `SKIP LOCKED`? → For "any seat"; useless for one specific seat.
- Avoid deadlocks with several seats? → Lock all in one statement, ORDER BY seat_code.
### Common mistakes
- `SKIP LOCKED` wrongly reports sold out while seats are only briefly held.
- Locking seats one by one in click order: deadlocks.
- Releasing expired holds while a payment is still in flight.
::::

## 1. The problem

One economy seat is left. The code reads `booked = 175`, checks `175 + 1 <= 176`, then writes `176`. Two requests at once: both pass the `if`, both write `176`, **177** tickets are sold while the data says 176. The same week, two customers pick seats 10A and 10B in opposite order, and one gets a 500 `deadlock detected`.

## 2. Key idea

`@Transactional` doesn't help because a plain `SELECT` takes no lock. Fold the check into the write: one conditional `UPDATE`, 0 rows means sold out, 1 row means held. PostgreSQL at READ COMMITTED waits for the earlier writer and re-evaluates the `WHERE` on the new version; InnoDB always reads the latest version on UPDATE.

Every booking for the same flight and class queues on **one row lock** until commit, so throughput ≈ `1 / lock hold time`. Call other services, compute prices and send email **before** the transaction.

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Conditional UPDATE | the default for counters and chosen seats | logic too complex for a `WHERE` |
| `FOR UPDATE SKIP LOCKED` | auto-assigned seats, job queues | the customer needs "this exact seat" |
| Lock in one `ORDER BY` statement | customers picking several seats | a single row |
| Optimistic `version` | low contention | hot counters: retry storms |
| Redis in front, DB behind | flash sales at tens of thousands per second | Redis as the source of truth |

## 3. In SQL

```sql
-- Counter: check and write in one statement
UPDATE flight_inventory SET booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass AND booked + :q <= sell_limit
RETURNING booked;                               -- 0 rows: sold out

-- Customer-picked seats: lock them all in the same order, then a conditional UPDATE
SELECT seat_code FROM seat_availability
WHERE  flight_id = :flightId AND seat_code = ANY(:seats)
ORDER  BY seat_code FOR UPDATE;
UPDATE seat_availability
SET    status = 'HELD', booking_id = :bookingId, held_until = now() + interval '15 minutes'
WHERE  flight_id = :flightId AND seat_code = ANY(:seats) AND status = 'AVAILABLE';
-- row count differs from seats requested: ROLLBACK, return 409 "seat just taken"
```

Schema layer: primary key `(flight_id, seat_code)`, `CHECK (booked <= sell_limit)`. Operations layer: periodic reconciliation queries. MySQL 8.4 has `SKIP LOCKED` but no partial indexes, and "select then UPDATE the same table" must be split into two statements.

::::deep[SKIP LOCKED, hold expiry and deadlock retries]
- **Auto-assigned seats**: a CTE `SELECT ... WHERE status = 'AVAILABLE' ORDER BY seat_code LIMIT :n FOR UPDATE SKIP LOCKED`, then UPDATE the picked seats. Fewer than `n` rows means roll back the whole transaction: a party of 2 doesn't want one seat.
- **The trap**: `SKIP LOCKED` also skips seats locked by transactions that may yet roll back. If you got too few, run a lock-free count (`AVAILABLE` plus unexpired `HELD`) before saying sold out.
- **Hold expiry**: a per-minute job releases `HELD` seats with `held_until < now()`, in batches of 1,000 with `SKIP LOCKED` so pods share the work; the hold query treats expired holds as free. Never release seats while a payment is in flight.
- **Deadlock retries**: keep one retry for SQLSTATE `40P01` (MySQL error 1213), and set `lock_timeout` to a few seconds.
::::

## 4. Working with AI

**Hand to AI:** a 32-client concurrency test on Testcontainers, reconciliation queries, a count that distinguishes sold out from temporarily held.

**Check yourself in AI-written code:**

- [ ] No read-then-`if`-then-write on counters; the check is in the `WHERE` and the row count is compared.
- [ ] The lock-holding transaction makes no HTTP calls, price computations or emails.
- [ ] The seat list is sorted and deduplicated before locking.
- [ ] A short `SKIP LOCKED` result triggers a recount before reporting sold out.
- [ ] Schema constraints act as the last line of defense.

## 5. Exercises

### Exercise 1: Review a seat-holding service

The AI wrote the code below and says "it's inside `@Transactional`, so it's safe". Find what breaks when 200 people book at once, and fix it.

```java
@Transactional
public void hold(long flightId, List<String> seats, long bookingId) {
    for (String s : seats) {                                  // in the order the customer clicked
        SeatAvailability seat = repo.find(flightId, s);
        if (!seat.isAvailable()) throw new SeatTakenException(s);
        pricing.quote(flightId, s);                           // HTTP call ~150 ms
        repo.markHeld(flightId, s, bookingId);
    }
}
```

::::deep[Solution 1]
- **Check-then-act**: `find` takes no lock; two customers both see the seat free and both `markHeld`. Use a conditional UPDATE with `status = 'AVAILABLE'` and compare the row count.
- **Deadlock**: seats are locked in click order; two customers choosing 10A/10B in opposite order deadlock. Sort the list and lock in one `ORDER BY seat_code` statement.
- **Lock held during HTTP**: 150 ms per seat inside the transaction; call `pricing` before opening it.
- **Half holds**: if the second seat is taken, the exception does roll back, but only after waiting on the first seat's lock. The section 3 version checks the whole set in two statements.
::::

### Exercise 2: "Sold out" or "try again"

Auto-assignment with `SKIP LOCKED` returns 1 seat for a party of 2. The AI suggests immediately returning "This flight is sold out". How do you fix it?

::::deep[Solution 2]
Roll back, then count without locks:

```sql
SELECT count(*) FILTER (WHERE status = 'AVAILABLE')                 AS free_now,
       count(*) FILTER (WHERE status = 'HELD' AND held_until > now()) AS held_temporarily
FROM   seat_availability WHERE flight_id = :flightId AND fare_class = :fareClass;
```

- `free_now >= 2`: seats are locked by unfinished transactions; retry after a few hundred ms with jitter.
- `free_now < 2` but large `held_temporarily`: say "seats are being held, try again in a few minutes".
- Both small: really sold out.
::::

## Summary

- Check-then-act oversells even inside `@Transactional`; fold the check into the write.
- Hot row: throughput ≈ 1 / lock hold time; make external calls before the transaction.
- `SKIP LOCKED` for "any seat"; a short result means recount without locks.
- Customer-picked seats: lock in one `ORDER BY seat_code` statement and keep a deadlock retry.
- Three layers: application, schema, reconciliation; Redis only absorbs load.

Further reading: [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).

## Useful phrases for interviews

- "Check-then-act in application code oversells, even inside a transaction, because a plain SELECT doesn't lock anything."
- "I fold the check into the write with a conditional update and look at the affected row count."
- "With a single counter per flight, the throughput ceiling is roughly one over the lock hold time, so the transaction has to be tiny."
- "For auto-assignment I use SKIP LOCKED, and if it comes back short I run a non-locking count before telling the user it's sold out."
- "When a customer picks several seats, I lock them in one statement in sorted order to avoid deadlocks."
- "I still keep a retry for deadlock and serialization errors, because some other code path might lock in a different order."
- "Expired holds are released by a batched job using SKIP LOCKED, so several pods can share the work."
- "I don't rely on one layer: the application, the schema constraints and a reconciliation query each catch different failures."
