---
title: "Airline booking: holding seats correctly when many people book at once"
description: "Two people buy the last seat on a flight and both get a ticket, although the code runs in @Transactional. How to hold a seat in one UPDATE, why the whole flight ends up queueing, how to lock several seats without a deadlock, and when you may say sold out."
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
Read the seat count, check it in Java, then write, and you will oversell, even inside `@Transactional`. Put the condition in the `WHERE` of the `UPDATE` and look at how many rows it changed. Every booking for a flight waits at that one row, so make no HTTP calls inside the transaction; and when customers pick their own seats, lock those seats in one fixed order.
:::

::::sheet
### Reading before writing sells a seat twice
This bug is called **check-then-act**. Two requests both read 175, pass the `if` and write 176, because a plain SELECT in `@Transactional` locks no rows.

- Put the condition in the UPDATE and look at the row count
- Or lock the row before reading with `SELECT ... FOR UPDATE`
- Or use optimistic locking with `version` when contention is low

### Conditional UPDATE on the seat counter
When the **conditional UPDATE** changes 0 rows, seats are sold out. Bookings wait at one row, so the maximum per second is 1 divided by the lock hold time.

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

### Locking seats: customer's choice or auto-assigned
When the system assigns seats, **SKIP LOCKED** skips the locked ones. When customers choose, lock all their seats in one statement in a fixed order to avoid a **deadlock**.

```mermaid
flowchart TD
  A{"How are seats chosen?"} -->|only a quantity| B["Counter: conditional UPDATE"]
  A -->|system assigns| C["FOR UPDATE SKIP LOCKED"]
  A -->|customer picks seats| D["ORDER BY seat_code FOR UPDATE"]
  B --> E["Compare row count, ROLLBACK if short"]
  C --> E
  D --> E
```

### Releasing expired seat holds
The hold statement treats a `HELD` seat past its `held_until` as free, and a job releases those seats every minute.

| Approach | Advantage | Drawback |
| --- | --- | --- |
| Periodic job | Simple reads | Releases up to 1 minute late |
| Check `held_until` when holding | Free as soon as it expires | Easy to forget to check both `status` and `held_until` |

### Preventing overselling in app, schema and operations
You need all three layers, because batch jobs and scripts can write straight to the database.

| Layer | Mechanism |
| --- | --- |
| Application | Conditional UPDATE, compare row count |
| Schema | PK `(flight_id, seat_code)`, `CHECK (booked <= sell_limit)` |
| Operations | Reconciliation queries + alerts |

### Remember
- Use a conditional UPDATE by default, without a prior SELECT.
- Call other services before the transaction; send email after commit or via an outbox.
- Set `lock_timeout` to a few seconds so no request waits forever.
- Redis only reduces load in front; the database makes the final decision.
### Interview points
- How do you prevent double booking? → Put the condition in the UPDATE's WHERE and check the row count.
- When do you use `SKIP LOCKED`? → When the system assigns seats, because any seat will do.
- How do you avoid deadlocks with several seats? → Lock them all in one statement with ORDER BY seat_code.
### Common mistakes
- Saying sold out as soon as `SKIP LOCKED` comes back short, when seats are only briefly locked.
- Locking seats one by one in click order, which causes deadlocks.
- Releasing expired seats while the customer is still paying.
::::

A flight may sell 176 tickets and has sold 175. Two customers click Book a few milliseconds apart:

```text
A: SELECT booked  -> 175        175 + 1 <= 176, OK
B: SELECT booked  -> 175        175 + 1 <= 176, OK
A: UPDATE booked = 176, COMMIT
B: UPDATE booked = 176, COMMIT
```

Both have a ticket, and the system says 176 while 177 were sold. The code has its `@Transactional`, but at the default level a plain `SELECT` locks nothing, so A and B never wait for each other.

## Hold a seat with one conditional UPDATE

**Check and hold the seat in one conditional `UPDATE`, then read the row count to know whether there was room.**

```sql
UPDATE flight_inventory SET booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass AND booked + :q <= sell_limit
RETURNING booked;                               -- 0 rows: sold out
```

B waits for A to commit, then PostgreSQL checks the `WHERE` again on the new number: 176 + 1 is more than 176, so 0 rows change. InnoDB also reads the latest version. MySQL has no `RETURNING`, so use the affected-row count.

Add a `CHECK (booked <= sell_limit)` to the table to stop scripts that change the data without going through the service.

## Shorten the lock on the seat counter row

**Everyone buying the same class on the same flight waits at one row, so keep the transaction that holds it as short as possible.**

Hold it for 2 ms and you serve about 500 bookings a second. With a 200 ms HTTP call inside, about 5.

- Get the price and call other services before opening the transaction. Send the email after the commit.
- Don't use a `version` column for this counter: hundreds read, one writes, the rest must retry.
- If a sale opens at tens of thousands of requests a second, put Redis in front to turn some away. The database still decides.

## Avoid deadlocks when a customer picks several seats

**When a customer picks several seats, lock them in one fixed order so two people never hold seats while waiting for each other.**

One person clicks 10A then 10B, another does the reverse. Lock in click order and one of them gets `deadlock detected`. With an `ORDER BY`, everyone locks 10A first:

```sql
-- lock them all in the same order, then a conditional UPDATE
SELECT seat_code FROM seat_availability
WHERE  flight_id = :flightId AND seat_code = ANY(:seats)
ORDER  BY seat_code FOR UPDATE;
UPDATE seat_availability
SET    status = 'HELD', booking_id = :bookingId, held_until = now() + interval '15 minutes'
WHERE  flight_id = :flightId AND seat_code = ANY(:seats) AND status = 'AVAILABLE';
-- row count differs from seats requested: ROLLBACK, return 409 "seat just taken"
```

- Still retry once on error code `40P01` (1213 on MySQL), because other code may lock in a different order.
- Set `lock_timeout` to a few seconds so nobody waits forever.

## Assign seats with FOR UPDATE SKIP LOCKED

**When the system assigns seats, `SKIP LOCKED` passes over locked ones, so people get seats in parallel.**

- Pick with `ORDER BY seat_code LIMIT :n FOR UPDATE SKIP LOCKED`. If you get fewer than you need, roll back; what to tell the customer is Exercise 2.
- A hold lasts 15 minutes. A job releases expired seats every minute, except for bookings in the middle of paying.
- The hold statement should also treat a `HELD` seat past its `held_until` as free, so nobody is wrongly turned away.

```mermaid
flowchart TD
  Q{"Inventory model?"} -->|"counter"| U["Conditional UPDATE + row count"]
  Q -->|"auto-assigned seats"| S["FOR UPDATE SKIP LOCKED"]
  Q -->|"customer picks seats"| O["ORDER BY seat_code FOR UPDATE"]
  U -.-> H["Hot row: max ≈ 1/lock hold time"]
  S -.->|trap| RC["Got too few? Recount without locks"]
```

## Exercises

### Exercise 1: Find the bugs in a seat-holding service

The AI wrote this and says "it's inside `@Transactional`, so it's safe". What breaks when 200 people book at once?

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
`find` takes no lock, so two customers both see the seat free and both call `markHeld`. This is the worst of the bugs, because it sells a seat twice and says nothing.

`markHeld` locks seats one by one in click order, so there will be deadlocks. And from the second seat on, the 150 ms `pricing` call runs while the previous seat is locked, so whoever is waiting for that seat waits for the HTTP call too.

Get prices for the whole list first, remove duplicate seats from it, and only then open a transaction with the two statements from the seat-picking section. Test it with 32 threads competing for one pair of seats in opposite orders: exactly one gets the seats, and none sees a deadlock.
::::

### Exercise 2: Answering the customer when SKIP LOCKED comes back short

A party of two lets the system choose, and `SKIP LOCKED` returns only 1 seat. The AI suggests answering "This flight is sold out" right away. Do you agree?

::::deep[Solution 2]
Not yet. `SKIP LOCKED` also skips seats inside transactions that haven't finished, and those may still roll back. Roll your own part back first, then count with a statement that takes no locks:

```sql
SELECT count(*) FILTER (WHERE status = 'AVAILABLE')                 AS free_now,
       count(*) FILTER (WHERE status = 'HELD' AND held_until > now()) AS held_temporarily
FROM   seat_availability WHERE flight_id = :flightId AND fare_class = :fareClass;
```

If `free_now` is 2 or more, the seats are only locked for a moment: wait a few hundred milliseconds, plus a little randomness, and try again. If `free_now` is small but `held_temporarily` is large, tell the customer the truth, that other people are holding seats and it's worth coming back in a few minutes. Only when both are small is it really sold out.
::::

## Useful phrases for interviews

- "Check-then-act in application code oversells, even inside a transaction, because a plain SELECT doesn't lock anything."
- "I fold the check into the write with a conditional update and look at the affected row count."
- "With a single counter per flight, the throughput ceiling is roughly one over the lock hold time, so the transaction has to be tiny."
- "For auto-assignment I use SKIP LOCKED, and if it comes back short I run a non-locking count before telling the user it's sold out."
- "When a customer picks several seats, I lock them in one statement in sorted order to avoid deadlocks."
- "I still keep a retry for deadlock and serialization errors, because some other code path might lock in a different order."
- "Expired holds are released by a batched job using SKIP LOCKED, so several pods can share the work."
- "I don't rely on one layer: the application, the schema constraints and a reconciliation query each catch different failures."
