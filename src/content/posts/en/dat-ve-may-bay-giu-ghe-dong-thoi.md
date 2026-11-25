---
title: "Airline booking: holding seats correctly when many people book at once"
description: "Airline case study, part 2: why check-then-act oversells, conditional updates for a counter and the throughput ceiling of a hot row, SKIP LOCKED for auto-assignment and its false sold-out trap, deadlocks when customers pick seats and how to lock in a fixed order, hold expiry, Spring Boot 3 code and MySQL 8 differences."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [seat-hold, conditional-update, skip-locked, deadlock, hot-row]
---

> **Airline booking database** series: [1. Flights, seats and overbooking](/en/posts/thiet-ke-database-dat-ve-may-bay) · **2. Holding seats under concurrency** · [3. Bookings, ledger and history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su)

[Part 1](/en/posts/thiet-ke-database-dat-ve-may-bay) chose between two seat inventory models: **one row per seat per flight** (`seat_availability`) and **one counter per flight per class** (`flight_inventory`). This part answers a classic interview question: **when a few hundred people book one flight at once, how do you avoid double-selling, deadlocks and wrongful rejections?** Read [transactions and locking](/en/posts/transaction-isolation-locking) (isolation levels, row locks, MVCC) first.

:::summary
- Check-then-act oversells even inside `@Transactional`; use `UPDATE ... WHERE booked + :q <= sell_limit`, then count rows.
- Hot row: ceiling ≈ 1 / lock hold time. Hold 2 ms ≈ 500 bookings/s; hold 200 ms and you get 5.
- Auto-assignment: `FOR UPDATE SKIP LOCKED`; if it comes back short, run a non-locking count before saying sold out.
- Customer picks seats: lock them all in one `ORDER BY seat_code FOR UPDATE`.
- Hold expiry: a cleanup job plus a lazy condition; never release seats while a payment is in flight.
- Three layers of defence: application, schema, reconciliation; Redis only absorbs load.

**Picture it:** a counter is a single ticket desk, so the longer each person stands there, the slower the whole queue; a seat table gives every seat its own desk.
:::

::::deep[The two inventory models from part 1]
- **One row per seat per flight**: `seat_availability`, status `AVAILABLE`/`HELD`/`BOOKED`/`BLOCKED`, with a `booking_id` and a `held_until`.
- **One counter per flight per class**: `flight_inventory` with `capacity`, `booked`, and a `sell_limit` generated from the overbooking rate.

The full schema is in [part 1](/en/posts/thiet-ke-database-dat-ve-may-bay).
::::

**At a glance:**

```mermaid
flowchart TD
  X[Check-then-act] -->|oversells| BAD[Wrong]
  Q{Seat model?} -->|counter| U["Conditional UPDATE + row count"]
  Q -->|auto-assign seat| S["FOR UPDATE SKIP LOCKED"]
  Q -->|customer picks seat| O["ORDER BY seat_code FOR UPDATE"]
  U -.-> H["Hot row: cap ≈ 1/lock time"]
  S -.->|trap| RC["Sold out? Recount without locks"]
  EX[Hold expiry] --> J["Cleanup job + lazy condition"]
  LY["Layers: app, schema, reconciliation"]
```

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

## 1. Why "read, then write" oversells

**Key idea:** two requests read, both pass the `if`, both write; `@Transactional` doesn't save you because a plain SELECT takes no lock.

```java
// WRONG under concurrency
Inventory inv = repo.find(flightId, "ECONOMY");          // booked = 175, sell_limit = 176
if (inv.booked() + qty <= inv.sellLimit()) {             // two requests both see 175 + 1 <= 176
    repo.setBooked(flightId, "ECONOMY", inv.booked() + qty);   // both write 176
}
```

It's not just overselling but a **lost update** (the later write silently overwrites the earlier one): both write `176`, so the numbers say 176 seats sold while 177 tickets exist.

| Correct approach | When |
| --- | --- |
| 1. Fold the check into the write (conditional update), count the rows | Default |
| 2. Lock before reading (`SELECT ... FOR UPDATE`), optionally with `SKIP LOCKED` | Complex logic, or "any row will do" |
| 3. Optimistic locking with a `version` column | Low contention |

::::deep[Why @Transactional doesn't help]
:::pitfall[Check-then-act inside @Transactional still oversells]{level=mid}
At READ COMMITTED (PostgreSQL's default) and REPEATABLE READ (MySQL's default), a plain SELECT takes no row lock. Two transactions both read `booked = 175`, both pass the check, both write `176`: you oversell and lose an update. Fix: put the condition into the write (`... WHERE ... AND booked + :q <= sell_limit`, then check the row count), or lock first with `SELECT ... FOR UPDATE`.
:::
::::

## 2. Counters: conditional updates and the hot row

**Key idea:** one conditional UPDATE is enough: 0 rows means sold out, 1 row means held; the check and the write live in one statement, so there's no gap.

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 rows: nothing left to sell. 1 row: q seats are held.
```

| Database | Why it's correct under concurrency |
| --- | --- |
| PostgreSQL (READ COMMITTED) | Waits for the earlier writer, then **re-evaluates the WHERE against the new row version** (EvalPlanQual) |
| MySQL InnoDB | An UPDATE is always a "current read" (reads the latest committed version and locks it), even at REPEATABLE READ |

::::deep[The same pattern in other posts]
Both mechanisms are covered in [transactions and locking](/en/posts/transaction-isolation-locking). [The cart and checkout post](/en/posts/gio-hang-va-dat-hang-spring) uses the same pattern to decrement stock from Spring Data JPA (`UPDATE ... WHERE stock >= :qty`), along with the `clearAutomatically` trap of `@Modifying`.
::::

### 2.1. The hot row: how much can a counter take

**Key idea:** every booking for the same flight and class queues on **one row lock** until commit, so throughput ≈ `1 / lock hold time`.

| Inside the transaction | Lock held | Throughput for the whole flight |
| --- | --- | --- |
| Just one UPDATE, then commit | A few hundred microseconds to 1–2 ms | Hundreds to thousands of bookings a second |
| Calling pricing, another service, sending an email | 200 ms | **5 bookings a second** |

:::pitfall[Doing slow work inside the transaction that holds the counter's row lock]{level=senior}
The lock queue then drains the connection pool. Call external systems **before** the transaction, which holds only the UPDATE and related INSERTs; set a `lock_timeout`.
:::

::::deep[Test results for the counter with 32 clients]
Every SQL statement in this post was run on PostgreSQL 16 against 6,480 flights and 1.17 million seat rows. Concurrent scenarios were driven by `pgbench` and parallel `psql` sessions; the MySQL parts were run on MySQL 8.4.

On a laptop, 32 clients fired 640 booking attempts (1–3 seats each) at one counter with `capacity = 168` and `overbook_rate = 0.05`. It finished with `booked = 176 = sell_limit`, the seats from successful attempts summed to exactly 176, and nothing went over. The tps number from such a tiny test means nothing for production; what it proves is correctness.

Hold the lock for 200 ms because the transaction calls the pricing service, the payment gateway or sends an email, and that flight is down to ~5 bookings a second. Side effects go through an outbox (a table of events written in the same transaction and sent after commit). A `lock_timeout` is the maximum time to wait for a lock: a request that waits too long fails fast instead of hanging.
::::

## 3. Auto-assigning seats: `FOR UPDATE SKIP LOCKED`

**Key idea:** when the customer just wants "any 2 seats", each transaction skips locked seats and takes the next ones, instead of everyone queuing for the first two.

```sql
WITH picked AS (
  SELECT seat_code
  FROM   seat_availability
  WHERE  flight_id = :flightId AND fare_class = :fareClass AND status = 'AVAILABLE'
  ORDER  BY seat_code
  LIMIT  :n
  FOR UPDATE SKIP LOCKED
)
UPDATE seat_availability s
SET    status = 'HELD', booking_id = :bookingId, held_until = now() + interval '15 minutes'
FROM   picked
WHERE  s.flight_id = :flightId AND s.seat_code = picked.seat_code
RETURNING s.seat_code;
-- Fewer than n rows returned: ROLLBACK, never hold half a group.
```

Fewer than `n` rows means roll back the whole transaction: a party of two doesn't want only one of them seated.

:::pitfall[SKIP LOCKED can report sold out while seats are still free]{level=senior}
`SKIP LOCKED` also skips rows locked by a transaction that **may still commit or roll back**. When it comes back short, run a non-locking count (`AVAILABLE` seats and `HELD` seats not yet expired, see Exercise 3) before saying sold out.
:::

::::deep[Testing SKIP LOCKED and the false sell-out]
- 32 clients making 160 attempts of 2 seats each against a 12-seat business cabin: exactly 6 succeeded, 154 were cleanly rejected, and no seat was held twice.
- False sell-out: a flight has exactly 2 seats left; A locks both, then rolls back (payment error, timeout). B, running at that moment, sees nothing and says "sold out", though a second later both are free.
- Verified on PostgreSQL 16: B got an empty result, and C, running after A's rollback, got both seats.
- The count tells "truly sold out" from "temporarily held"; if they're held, say "someone is holding these seats, try again in a few seconds".
::::

::::deep[EXPLAIN: why the partial index still shows a Filter]
The query plan for seat picking:

```text
Limit
  -> LockRows
       -> Index Scan using seat_avail_free_idx on seat_availability
            Index Cond: ((flight_id = 100) AND (fare_class = 'ECONOMY'))
            Filter: (status = 'AVAILABLE')
```

:::til[A FOR UPDATE over a partial index still re-filters the status condition]{level=senior}
The partial index `WHERE status = 'AVAILABLE'` (an index that only contains rows matching the condition) holds only free seats, yet EXPLAIN still shows `Filter: (status = 'AVAILABLE')`. The reason: the index can point at a stale row version. Once the row is locked (the `LockRows` node), PostgreSQL re-checks the condition against the **latest version** (EvalPlanQual), because someone may have just flipped the seat to `HELD` and committed. That's why seat picking never returns a seat that was just grabbed, even when the index hasn't caught up.
:::
::::

## 4. Customers picking seats: lock in a fixed order

**Key idea:** locking seats one by one in click order deadlocks when two customers pick the same pair in opposite orders; lock **all the seats in one statement, in a fixed order**, then do the conditional UPDATE.

```text
T1: UPDATE ... seat_code = '10A'   -- locks 10A
T2: UPDATE ... seat_code = '10B'   -- locks 10B
T1: UPDATE ... seat_code = '10B'   -- waits for T2
T2: UPDATE ... seat_code = '10A'   -- waits for T1 → ERROR: deadlock detected
```

PostgreSQL aborts one transaction after `deadlock_timeout` (1 second by default); without a retry the user sees a 500. The fix:

```sql
BEGIN;
SELECT seat_code, status
FROM   seat_availability
WHERE  flight_id = :flightId AND seat_code = ANY(:seats)
ORDER  BY seat_code
FOR UPDATE;                                   -- every transaction locks in the same order

UPDATE seat_availability
SET    status = 'HELD', booking_id = :bookingId, held_until = now() + interval '15 minutes'
WHERE  flight_id = :flightId AND seat_code = ANY(:seats) AND status = 'AVAILABLE';
-- updated rows must equal the number of seats requested; otherwise ROLLBACK and say "a seat was just taken"
COMMIT;
```

:::pitfall[Locking seats one by one in click order causes deadlocks]{level=senior}
Keep a retry for deadlock errors anyway (SQLSTATE `40P01` on PostgreSQL, error 1213 on MySQL): other code paths may lock in a different order.
:::

::::deep[Deadlock tests on PostgreSQL 16 and MySQL]
- A deadlock: two transactions each hold one lock and wait for the other's. The T1/T2 scenario above: after about a second one transaction is aborted and the other wins. No data is lost.
- MySQL InnoDB detects the deadlock almost immediately and rolls back the smaller transaction.
- After the fix: lock all the seats in **one** `SELECT ... WHERE seat_code = ANY(:seats) ORDER BY seat_code FOR UPDATE`, then do a conditional UPDATE on `status = 'AVAILABLE'` and compare the row count.
- Two customers picking `{10C,10D}` and `{10D,10C}` at once: no more deadlock. The second transaction waits, `FOR UPDATE` returns the latest status `HELD`, the UPDATE touches 0 rows, and the application rolls back and asks the customer to pick again.
::::

## 5. Hold expiry

**Key idea:** a `HELD` seat has a `held_until`; use both: the lazy condition in the hold statement so nobody is turned away wrongly, and a cleanup job so the table stays tidy.

```sql
-- Option 1: a periodic job releases seats (every minute)
UPDATE seat_availability
SET    status = 'AVAILABLE', booking_id = NULL, held_until = NULL
WHERE  status = 'HELD' AND held_until < now();

-- Option 2: treat expired holds as free right in the read
SELECT seat_code FROM seat_availability
WHERE  flight_id = :flightId
  AND (status = 'AVAILABLE' OR (status = 'HELD' AND held_until < now()));
```

| Approach | Pro | Con |
| --- | --- | --- |
| Periodic job | Simple reads and indexes (`status = 'AVAILABLE'`) | Up to a minute late |
| Lazy expiry at read time | Free the second it expires | Every statement must remember the double condition |

Never release seats while a payment is still in flight ([payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay)).

::::deep[A cleanup job on several instances]
With a periodic job, an expired seat stays "held" until the next run. With lazy expiry, the partial index no longer covers everything. The job must be safe with several instances running: a conditional update like the one above is enough, see [Cron jobs](/en/posts/cron-job). The biggest cost of lazy expiry is that one code path forgets the double condition. A batched version with `SKIP LOCKED` is in Exercise 2.
::::

## 6. Calling it from Spring Boot 3

**Key idea:** the repository runs the two statements from section 4 and compares row counts; the service throws so `@Transactional` rolls back and the controller returns `409 Conflict`.

Sort and de-duplicate the seat list in Java before locking; on MySQL use `IN (:s)` with a `List`.

::::deep[Full code: SeatHoldRepository and SeatHoldService]
Passing an array to `ANY(:s)` relies on the PostgreSQL driver binding `String[]` as an array parameter. The Java only illustrates the calls and wasn't run (the SQL inside it was run directly on PostgreSQL).

```java
@Repository
@RequiredArgsConstructor
class SeatHoldRepository {
    private final JdbcClient jdbc;   // Spring Framework 6.1+

    /** Holds exactly the seats the customer chose; false if any seat was taken by someone else. */
    boolean holdChosenSeats(long flightId, List<String> seats, long bookingId) {
        String[] sorted = seats.stream().sorted().distinct().toArray(String[]::new);
        jdbc.sql("""
                SELECT seat_code FROM seat_availability
                WHERE flight_id = :f AND seat_code = ANY(:s)
                ORDER BY seat_code FOR UPDATE""")
            .param("f", flightId).param("s", sorted)
            .query(String.class).list();
        int held = jdbc.sql("""
                UPDATE seat_availability
                SET status = 'HELD', booking_id = :b, held_until = now() + interval '15 minutes'
                WHERE flight_id = :f AND seat_code = ANY(:s) AND status = 'AVAILABLE'""")
            .param("b", bookingId).param("f", flightId).param("s", sorted)
            .update();
        return held == sorted.length;
    }
}

@Service
@RequiredArgsConstructor
class SeatHoldService {
    private final SeatHoldRepository seats;

    @Transactional
    public void hold(long flightId, List<String> chosen, long bookingId) {
        if (!seats.holdChosenSeats(flightId, chosen, bookingId)) {
            // throw so @Transactional rolls back; the controller maps it to 409 Conflict
            throw new SeatTakenException(flightId, chosen);
        }
    }
}
```
::::

::::deep[Where these statements live in DDD]
These SQL calls belong behind a repository in the booking context, while the rule "hold for at most 10 minutes, release the seats on expiry" belongs to the booking aggregate. How this very problem splits into bounded contexts (Booking, Flight, Payment) and a package tree is in [DDD and package structure](/en/posts/ddd-va-cau-truc-package).
::::

## 7. Differences on MySQL 8

**Key idea:** MySQL 8.4 has `SKIP LOCKED` and equally safe conditional updates, but no partial indexes, and "pick then update the same table" must be split into two statements.

::::deep[Comparison table: PostgreSQL 16 vs MySQL 8.4]
| Point | PostgreSQL 16 | MySQL 8.4 |
| --- | --- | --- |
| `SKIP LOCKED`, `NOWAIT` | Yes | Yes (since 8.0.1), tested |
| Partial index `WHERE status = 'AVAILABLE'` | Yes | No; use a composite index `(flight_id, status, fare_class, seat_code)` |
| Pick and update in one statement (CTE with `FOR UPDATE SKIP LOCKED` + UPDATE) | Yes | A subquery can't read the table being updated (error 1093); the simple, tested way: `SELECT ... FOR UPDATE SKIP LOCKED` then `UPDATE ... WHERE seat_code IN (...)` in the same transaction |
| CHECK constraints | Yes | Enforced since 8.0.16 (silently ignored before); tested, `booked <= sell_limit` is rejected |
| `STORED` generated columns | Yes | Yes |
| Conditional UPDATE under concurrency | Re-evaluates WHERE on the new version | Current read, also safe; watch out for gap locks (locks on the gaps between index values) when the WHERE is a range |
| Indexes on foreign keys | **Not created automatically** | InnoDB creates one if missing |
::::

## 8. Which technique, and the layers of defence

**Key idea:** default to a conditional update; use a pessimistic lock when the logic is too complex for a WHERE; always have three layers of defence.

| Technique | Fits | Watch out |
| --- | --- | --- |
| Conditional update | Default for counters and chosen seats | Shortest lock hold |
| Pessimistic lock | Logic too complex for a WHERE | Remember `ORDER BY` |
| `SKIP LOCKED` | Auto-assignment, job queues | Pointless for "this exact seat" |
| Optimistic lock with `version` | Low contention | Bad for a hot counter |
| Redis first, DB after | Flash sales at tens of thousands a second | Two sources of truth to reconcile |

Redis can't be the source of truth: the database has the final say, Redis only absorbs load.

| Layer | Mechanism | Catches |
| --- | --- | --- |
| Application | Conditional update or ordered locking, row-count check | Almost every concurrent case |
| Schema | Primary key `(flight_id, seat_code)`, `CHECK (booked <= sell_limit)` | Bugs in code, manual scripts |
| Operations | Periodic reconciliation queries + alerts | Drift constraints can't express |

::::deep[Each technique in detail, Redis and the schema]
- **Conditional update** (`WHERE booked + q <= sell_limit` or `WHERE status = 'AVAILABLE'`, then count rows): one statement, no prior read.
- **Pessimistic lock** (`SELECT ... FOR UPDATE`, then decide in Java): lock in a fixed order and keep the transaction short.
- **Optimistic locking with `version`**: good for editing booking details; bad for a hot counter, because hundreds of requests retry at once.
- **Hold in Redis first** (DECR or a Lua script with a TTL), write to the DB afterwards: only worth it once you've measured the DB as the bottleneck.
- The schema also has a CHECK tying status to `booking_id` and a partial unique index on active tickets ([part 3](/en/posts/dat-ve-may-bay-booking-ledger-lich-su)). Reconciliation catches drift between tables.
- Redis: replication is asynchronous, so a DECR that already returned "OK" can vanish on failover; depending on RDB/AOF settings, a restart loses a few more seconds of data. Details in [Redis: persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster).
- No single layer is enough, because there's always a batch job, a hand-written fix-up script or a new code path that bypasses the service.
- When what you hold is a time range (a room by the night, a meeting room by the slot), `UNIQUE` can't express "no overlap". PostgreSQL enforces it at the schema layer with a GiST exclusion constraint (`EXCLUDE USING gist (room_id WITH =, during WITH &&)`).
- [Optimistic or pessimistic locking](/en/posts/optimistic-va-pessimistic-locking) measures these options side by side on a 100-seat flight with 400 concurrent requests: naive, `FOR UPDATE`, conditional update, version, a Redis lock with and without a fencing token.
::::

::::deep[An example reconciliation query]
Find seats marked `BOOKED` with no active ticket (the same idea works for a counter that disagrees with the tickets issued):

```sql
SELECT sa.flight_id, sa.seat_code
FROM   seat_availability sa
LEFT JOIN ticket t ON t.flight_id = sa.flight_id AND t.seat_code = sa.seat_code
                  AND t.status IN ('ISSUED', 'USED')
WHERE  sa.status = 'BOOKED' AND t.ticket_id IS NULL
  AND  sa.flight_id IN (SELECT flight_id FROM flight WHERE departure_time > now());
```
::::

## Exercises

### Exercise 1: Choosing seats safely

Task: write a "hold the seats the customer chose" service that never deadlocks, never holds half a selection, and reports the right error when a seat was just taken by someone else.

::::deep[Solution to Exercise 1]
See sections 4 and 6: sort and de-duplicate the seat list; `SELECT ... ORDER BY seat_code FOR UPDATE`; conditional UPDATE on `status = 'AVAILABLE'`; compare row counts; on mismatch, throw so the transaction rolls back and return `409 Conflict`. A senior would add: one retry for deadlock or serialization errors; a `lock_timeout` of a few seconds; a metric of 409s per flight to spot hot flights.
::::

### Exercise 2: A release job running on several instances

Task: the service runs 4 pods, each with an `@Scheduled` job that releases expired holds every minute. Sometimes tens of thousands of seats expire at once (an abandoned promotion). Write the SQL so pods don't block each other, each run holds locks briefly, and no seat is released twice.

::::deep[Solution to Exercise 2]
Work in batches, picking each batch with `SKIP LOCKED` so the pods share the work:

```sql
WITH batch AS (
  SELECT flight_id, seat_code
  FROM   seat_availability
  WHERE  status = 'HELD' AND held_until < now()
  ORDER  BY held_until
  LIMIT  1000
  FOR UPDATE SKIP LOCKED
)
UPDATE seat_availability s
SET    status = 'AVAILABLE', booking_id = NULL, held_until = NULL
FROM   batch
WHERE  s.flight_id = batch.flight_id AND s.seat_code = batch.seat_code
RETURNING s.flight_id, s.seat_code;
```

Loop until it returns 0 rows, one transaction per batch. Two pods running at once take different batches; the `status = 'HELD'` condition is re-checked after locking, so no seat is released twice. The partial index `(held_until) WHERE status = 'HELD'` keeps batch selection cheap.

A senior would add:

- With a counter instead of per-seat rows, releasing is `UPDATE flight_inventory SET booked = booked - :q`. It must be tied to moving the booking to `EXPIRED` in the same transaction (a conditional update on the booking status) so it's never subtracted twice.
- Never release a booking that has a payment in progress ([the payment gateway post](/en/posts/tich-hop-cong-thanh-toan-vnpay)).
::::

### Exercise 3: "Sold out" or "try again"

Task: auto-assignment with `SKIP LOCKED` comes back short. Write the query that tells a real sell-out from a temporary hold.

::::deep[Solution to Exercise 3]
```sql
SELECT count(*) FILTER (WHERE status = 'AVAILABLE')                       AS free_now,
       count(*) FILTER (WHERE status = 'HELD' AND held_until > now())       AS held_temporarily
FROM   seat_availability
WHERE  flight_id = :flightId AND fare_class = :fareClass;
```

This query takes no locks (it reads a snapshot), so it never blocks.

- `free_now >= n`: the seats are locked by transactions that haven't finished; retry after a few hundred milliseconds with jitter.
- `free_now + held_temporarily >= n`: seats may free up if someone abandons their hold; say "someone is holding these seats".
- Only when both are below `n` do you say sold out.
::::

## Remember

- [ ] Check-then-act oversells even inside `@Transactional`; fold the check into the write.
- [ ] Counter: a conditional UPDATE plus a row-count check; correct on both PostgreSQL and MySQL.
- [ ] Hot row: throughput ≈ 1 / lock hold time; call external systems before the transaction.
- [ ] `SKIP LOCKED` for "any seat will do"; if it comes back short, re-count without locking.
- [ ] Customer-chosen seats: lock in one `ORDER BY seat_code` statement, keep a deadlock retry.
- [ ] Three layers: application, schema, reconciliation; never release seats mid-payment.

## Useful phrases for interviews

- "Check-then-act in application code oversells, even inside a transaction, because a plain SELECT doesn't lock anything."
- "I fold the check into the write with a conditional update and look at the affected row count."
- "With a single counter per flight, the throughput ceiling is roughly one over the lock hold time, so the transaction has to be tiny."
- "For auto-assignment I use SKIP LOCKED, and if it comes back short I run a non-locking count before telling the user it's sold out."
- "When a customer picks several seats, I lock them in one statement in sorted order to avoid deadlocks."
- "I still keep a retry for deadlock and serialization errors, because some other code path might lock in a different order."
- "Expired holds are released by a batched job using SKIP LOCKED, so several pods can share the work."
- "I don't rely on one layer: the application, the schema constraints and a reconciliation query each catch different failures."
