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

[Part 1](/en/posts/thiet-ke-database-dat-ve-may-bay) chose a model for seat inventory: either **one row per seat per flight** (`seat_availability`, with status `AVAILABLE`/`HELD`/`BOOKED`/`BLOCKED`, a `booking_id` and a `held_until`), or **one counter per flight per class** (`flight_inventory` with `capacity`, a generated `sell_limit` derived from the overbooking rate, and `booked`). This part answers the question every system design interview about reservations gets to: **when a few hundred people book the same flight at once, how do you avoid selling a seat twice, avoid deadlocks, avoid turning people away for no reason, and still stay fast?**

Every SQL statement here was run on PostgreSQL 16 against 6,480 flights and 1.17 million seat rows, with concurrent scenarios driven by `pgbench` and parallel `psql` sessions; the MySQL parts were run on MySQL 8.4.

Read first: [part 1](/en/posts/thiet-ke-database-dat-ve-may-bay) (the schema), and [transactions and locking](/en/posts/transaction-isolation-locking) (isolation levels, row locks, MVCC).

## 1. Why "read, then write" oversells

The most natural code reads, checks in Java, then writes:

```java
// WRONG under concurrency
Inventory inv = repo.find(flightId, "ECONOMY");          // booked = 175, sell_limit = 176
if (inv.booked() + qty <= inv.sellLimit()) {             // two requests both see 175 + 1 <= 176
    repo.setBooked(flightId, "ECONOMY", inv.booked() + qty);   // both write 176
}
```

Two requests read the same value, both pass the `if`, both write. The result isn't just overselling but also a **lost update**: both write `176`, so the numbers say 176 seats sold while 177 tickets exist. `@Transactional` doesn't save you: at READ COMMITTED (PostgreSQL's default) or REPEATABLE READ (MySQL's default), a plain SELECT locks nothing.

There are three correct approaches, and the rest of the post is about when to use which:

1. **Fold the check into the write** (a conditional update), then count the affected rows.
2. **Lock before reading** (`SELECT ... FOR UPDATE`), optionally with `SKIP LOCKED` when "any row will do".
3. **Detect the conflict at write time** (optimistic locking with a `version`), which suits low contention.

:::pitfall[Check-then-act inside @Transactional still oversells]{level=mid}
Wrapping "SELECT the sold count, check it in Java, UPDATE the new value" in `@Transactional` doesn't make it safe: at PostgreSQL's READ COMMITTED and MySQL's REPEATABLE READ, a plain SELECT takes no row lock, so two transactions both read `booked = 175`, both pass the check, both write `176`. You oversell and lose an update on top of it. Put the condition into the write (`UPDATE ... SET booked = booked + :q WHERE ... AND booked + :q <= sell_limit`, then check the row count), or lock the row before reading with `SELECT ... FOR UPDATE`.
:::

## 2. Counters: conditional updates and the hot row

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 rows: nothing left to sell. 1 row: q seats are held.
```

For the counter model, a single conditional UPDATE like this is enough; there's no need for a `SELECT ... FOR UPDATE` first. Why it's correct under concurrency: at PostgreSQL's READ COMMITTED, when an UPDATE hits a row another transaction just modified, it waits for that transaction to finish and then **re-evaluates the WHERE clause against the new row version** (the EvalPlanQual mechanism). In MySQL InnoDB, an UPDATE is always a "current read" of the latest committed version, even at the default REPEATABLE READ. Both mechanisms are covered in more depth in [transactions and locking](/en/posts/transaction-isolation-locking).

### 2.1. The hot row: how much can a counter take

With a counter, every booking transaction for the same flight and class must take the write lock on **the same row** in turn and hold it until commit. Maximum throughput on that row is roughly `1 / lock hold time`. A transaction that is just one UPDATE and an immediate commit (a few hundred microseconds to 1–2 ms) gets hundreds to thousands of bookings a second. But if the transaction also calls pricing, another service, or sends an email, each booking holds the lock for 200 ms and the ceiling drops to **5 bookings a second** for the whole flight.

In a test on a laptop, 32 clients fired 640 booking attempts (1–3 seats each) at one counter with `capacity = 168` and `overbook_rate = 0.05`: it finished with `booked = 176 = sell_limit`, the seats from successful attempts summed to exactly 176, and nothing went over. The tps number from such a tiny test means nothing for production; correctness is what it shows.

:::pitfall[Doing slow work inside the transaction that holds the counter's row lock]{level=senior}
With a counter-based seat inventory, every booking on the same flight queues on one row lock. That flight's throughput is roughly one divided by the lock hold time: hold it for 2 ms and you get about 500 bookings a second; hold it for 200 ms because the same transaction calls the pricing service, the payment gateway or sends an email, and you're down to about 5 a second, with the lock queue draining the connection pool. Rule: compute and call external systems **before** the transaction; the transaction contains only the conditional UPDATE and related INSERTs; side effects go through an outbox after commit. Set a `lock_timeout` so a request that waits too long fails fast instead of hanging.
:::

## 3. Auto-assigning seats: `FOR UPDATE SKIP LOCKED`

The customer doesn't pick seats; they just want "any 2 economy seats". If every request runs `SELECT ... LIMIT 2 FOR UPDATE`, they all target **the first two seats**, queue behind each other, and most of them have to read again. `SKIP LOCKED` lets each transaction skip rows that are currently locked and take the next seats:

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

The application has to count the result: fewer than `n` rows means roll back the whole transaction, because a party of two doesn't want only one of them seated. In a test with 32 clients making 160 attempts of 2 seats each against a 12-seat business cabin: exactly 6 attempts succeeded, each with exactly 2 seats, 154 were cleanly rejected, and no seat was held twice.

:::pitfall[SKIP LOCKED can report sold out while seats are still free]{level=senior}
`SKIP LOCKED` also skips rows locked by a transaction that **may still commit or roll back**. If a flight has exactly 2 seats left and transaction A locks both and then rolls back (payment error, timeout, failed validation), transaction B running at that moment sees no seats and returns "sold out", even though a second later both seats are free again. Verified on PostgreSQL 16: B got an empty result while A held the rows, and C, running after A's rollback, got both seats. The fix: when `SKIP LOCKED` comes back short, run a non-locking count (`count(*)` of `AVAILABLE` seats and `HELD` seats not yet expired) to tell "truly sold out" from "temporarily held", and tell the user "someone is holding these seats, try again in a few seconds" instead of "sold out".
:::

The query plan for seat picking shows an interesting detail:

```text
Limit
  -> LockRows
       -> Index Scan using seat_avail_free_idx on seat_availability
            Index Cond: ((flight_id = 100) AND (fare_class = 'ECONOMY'))
            Filter: (status = 'AVAILABLE')
```

:::til[A FOR UPDATE over a partial index still re-filters the status condition]{level=senior}
The partial index `WHERE status = 'AVAILABLE'` holds only free seats, yet the EXPLAIN of `SELECT ... WHERE status = 'AVAILABLE' ... FOR UPDATE SKIP LOCKED` still shows `Filter: (status = 'AVAILABLE')`. The reason: the index can point at a stale row version, and once the row is locked (the `LockRows` node), PostgreSQL must re-check the condition against the **latest version** of the row (EvalPlanQual), because another transaction may have just flipped the seat to `HELD` and committed. That re-check is why seat picking never returns a seat someone else just grabbed, even when the index hasn't caught up yet.
:::

## 4. Customers picking seats: lock in a fixed order

The customer picks exactly 10A and 10B. A common implementation is a loop: for each seat the customer clicked, run one UPDATE. If the first customer clicks 10A then 10B and the second clicks 10B then 10A, the two transactions lock each other out:

```text
T1: UPDATE ... seat_code = '10A'   -- locks 10A
T2: UPDATE ... seat_code = '10B'   -- locks 10B
T1: UPDATE ... seat_code = '10B'   -- waits for T2
T2: UPDATE ... seat_code = '10A'   -- waits for T1 → ERROR: deadlock detected
```

Run for real on PostgreSQL 16: after about a second (the default `deadlock_timeout`), one transaction is aborted with `deadlock detected` and the other wins. No data is lost, but the user sees a 500 unless there's a retry. The fix is to lock **all the seats you need in one statement, in a fixed order**, and only then do the conditional update:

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

Tested with two customers picking `{10C,10D}` and `{10D,10C}` at the same time: no more deadlock; the second transaction waits, then `FOR UPDATE` returns the latest status, `HELD`, the UPDATE touches 0 rows, and the application rolls back and asks the customer to pick again.

:::pitfall[Locking seats one by one in click order causes deadlocks]{level=senior}
Holding several seats with a loop of "one UPDATE per seat in the order the user chose them" deadlocks when two customers pick the same pair in opposite orders: T1 locks 10A and waits for 10B, T2 locks 10B and waits for 10A. PostgreSQL detects it after `deadlock_timeout` (1 second by default) and aborts one transaction; MySQL InnoDB detects it almost immediately and rolls back the smaller transaction. The fix: lock all the seats in **one** `SELECT ... WHERE seat_code = ANY(:seats) ORDER BY seat_code FOR UPDATE`, then do a conditional UPDATE on `status = 'AVAILABLE'` and compare the row count. Keep a retry for deadlock errors anyway (SQLSTATE `40P01` on PostgreSQL, error 1213 on MySQL), because other code paths may lock in a different order.
:::

## 5. Hold expiry

A `HELD` seat has a `held_until`. There are two ways to release seats when the customer doesn't pay:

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

:::tradeoff[Release expired holds with a periodic job or treat them as free at read time]{level=mid}
- **Periodic job**: reads and indexes stay simple (just `status = 'AVAILABLE'`), but an expired seat stays "held" until the next run (up to a minute), and the job must be safe with several instances running (a conditional update like the one above is enough; see [Cron jobs](/en/posts/cron-job)).
- **Lazy expiry at read time**: the seat frees up the second it expires, with no dependency on a job; but every read and every hold statement must remember the double condition, the partial index `WHERE status = 'AVAILABLE'` no longer covers everything, and it's easy for one code path to forget.
- In practice, use **both**: the lazy condition in the hold statement so nobody is turned away wrongly, and the cleanup job so the table stays tidy and reports are correct. One important caveat: before releasing the seats of a booking that is waiting for payment, make sure no payment is in flight (see [the payment gateway integration post](/en/posts/tich-hop-cong-thanh-toan-vnpay)).
:::

## 6. Calling it from Spring Boot 3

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

This Java illustrates the calls and wasn't run for this post (the SQL inside it was run directly on PostgreSQL). Passing a Java array to `ANY(:s)` relies on the PostgreSQL driver binding `String[]` as an array parameter; on MySQL use `IN (:s)` with a `List`.

These SQL calls belong behind a repository in the booking context, while the rule "hold for at most 10 minutes, release the seats on expiry" belongs to the booking aggregate; how this very problem splits into bounded contexts (Booking, Flight, Payment) and a package tree is in [DDD and package structure](/en/posts/ddd-va-cau-truc-package).

## 7. Differences on MySQL 8

| Point | PostgreSQL 16 | MySQL 8.4 |
| --- | --- | --- |
| `SKIP LOCKED`, `NOWAIT` | Yes | Yes (since 8.0.1), tested |
| Partial index `WHERE status = 'AVAILABLE'` | Yes | No; use a composite index `(flight_id, status, fare_class, seat_code)` |
| Pick and update in one statement (CTE with `FOR UPDATE SKIP LOCKED` + UPDATE) | Yes | A subquery can't read the table being updated (error 1093); the simple, tested way: `SELECT ... FOR UPDATE SKIP LOCKED` then `UPDATE ... WHERE seat_code IN (...)` in the same transaction |
| CHECK constraints | Yes | Enforced since 8.0.16 (silently ignored before); tested, `booked <= sell_limit` is rejected |
| `STORED` generated columns | Yes | Yes |
| Conditional UPDATE under concurrency | Re-evaluates WHERE on the new version | Current read, also safe; watch out for gap locks when the WHERE is a range |
| Indexes on foreign keys | **Not created automatically** | InnoDB creates one if missing |

## 8. Which technique, and the layers of defence

:::tradeoff[Holding inventory with a conditional update, a pessimistic lock, an optimistic lock or Redis]{level=senior}
- **Conditional update** (`UPDATE ... WHERE booked + q <= sell_limit` or `WHERE status = 'AVAILABLE'`, then count rows): one statement, no prior read, shortest lock hold. The default choice for both counters and chosen seats.
- **Pessimistic lock** (`SELECT ... FOR UPDATE`, then decide in Java): needed when the check is too complex for a WHERE clause; remember `ORDER BY` to lock in a fixed order, and keep the transaction short.
- **`SKIP LOCKED`**: only fits "any row will do" (auto-assignment, job queues); pointless for "this exact seat".
- **Optimistic locking with `version`**: good under low contention (editing booking details); bad for a hot counter, because hundreds of requests retry at once.
- **Hold in Redis first** (DECR or a Lua script with a TTL), write to the DB afterwards: survives flash sales at tens of thousands of requests a second, at the price of two sources of truth to reconcile. Only worth it once you've measured the DB as the bottleneck.
:::

If you do hold in Redis, Redis still can't be the source of truth for holds: replication is asynchronous, so a DECR that already returned "OK" can vanish on failover, and depending on RDB/AOF settings a restart loses a few more seconds of data. The database has the final say and Redis only absorbs load; what Redis loses in each case is in [Redis: persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster).

No single layer is enough, because there's always a batch job, a hand-written fix-up script or a new code path that bypasses the service. A trustworthy reservation system has three layers:

| Layer | Mechanism | Catches |
| --- | --- | --- |
| Application | Conditional update or ordered locking, row-count check | Almost every concurrent case |
| Schema | Primary key `(flight_id, seat_code)`, CHECK tying status to `booking_id`, `CHECK (booked <= sell_limit)`, a partial unique index on active tickets ([part 3](/en/posts/dat-ve-may-bay-booking-ledger-lich-su)) | Bugs in code, manual scripts |
| Operations | Periodic reconciliation queries + alerts | Drift between tables that constraints can't express |

When what you hold is a time range rather than a row (a room by the night, a meeting room by the slot), `UNIQUE` can't express "no overlap". PostgreSQL enforces it at the schema layer with a GiST exclusion constraint (`EXCLUDE USING gist (room_id WITH =, during WITH &&)`); see [Index types beyond the B-tree](/en/posts/cac-loai-index-gin-gist-lsm-bitmap).

An example reconciliation query: seats marked `BOOKED` with no active ticket, or a counter that disagrees with the tickets issued:

```sql
SELECT sa.flight_id, sa.seat_code
FROM   seat_availability sa
LEFT JOIN ticket t ON t.flight_id = sa.flight_id AND t.seat_code = sa.seat_code
                  AND t.status IN ('ISSUED', 'USED')
WHERE  sa.status = 'BOOKED' AND t.ticket_id IS NULL
  AND  sa.flight_id IN (SELECT flight_id FROM flight WHERE departure_time > now());
```

To see these options measured side by side (naive, `FOR UPDATE`, conditional update, version, a Redis lock with and without a fencing token) on a 100-seat flight with 400 concurrent requests, see [Optimistic or pessimistic locking](/en/posts/optimistic-va-pessimistic-locking).

## Exercises

### Exercise 1: Choosing seats safely

Task: write a "hold the seats the customer chose" service that never deadlocks, never holds half a selection, and reports the right error when a seat was just taken by someone else.

Solution: see sections 4 and 6: sort and de-duplicate the seat list; `SELECT ... ORDER BY seat_code FOR UPDATE`; conditional UPDATE on `status = 'AVAILABLE'`; compare row counts; on mismatch, throw so the transaction rolls back and return `409 Conflict`. A senior would add: one retry for deadlock or serialization errors; a `lock_timeout` of a few seconds; a metric of 409s per flight to spot hot flights.

### Exercise 2: A release job running on several instances

Task: the service runs 4 pods, each with an `@Scheduled` job that releases expired holds every minute. Sometimes tens of thousands of seats expire at once (an abandoned promotion). Write the SQL so pods don't block each other, each run holds locks briefly, and no seat is released twice.

Solution: work in batches, picking each batch with `SKIP LOCKED` so the pods share the work:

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

Loop until it returns 0 rows, one transaction per batch. Two pods running at once take different batches; the `status = 'HELD'` condition is re-checked after locking, so no seat is released twice. The partial index `(held_until) WHERE status = 'HELD'` keeps batch selection cheap. A senior would add: with a counter instead of per-seat rows, releasing is `UPDATE flight_inventory SET booked = booked - :q`, and it must be tied to moving the booking to `EXPIRED` in the same transaction (a conditional update on the booking status) so it's never subtracted twice; and never release a booking that has a payment in progress ([the payment gateway post](/en/posts/tich-hop-cong-thanh-toan-vnpay)).

### Exercise 3: "Sold out" or "try again"

Task: auto-assignment with `SKIP LOCKED` comes back short. Write the query that tells a real sell-out from a temporary hold.

Solution:

```sql
SELECT count(*) FILTER (WHERE status = 'AVAILABLE')                       AS free_now,
       count(*) FILTER (WHERE status = 'HELD' AND held_until > now())       AS held_temporarily
FROM   seat_availability
WHERE  flight_id = :flightId AND fare_class = :fareClass;
```

This query takes no locks (it reads a snapshot), so it never blocks. `free_now >= n` means the seats are locked by transactions that haven't finished yet: retry after a few hundred milliseconds with jitter. `free_now + held_temporarily >= n` means seats may free up if someone abandons their hold: say "someone is holding these seats". Only when both are below `n` do you say sold out.

## Interview questions

### Junior

:::interview[What is check-then-act and why is it wrong under concurrency?]{level=junior}
Reading state, checking a condition in code, then writing based on the value you read. Between the read and the write another request may have changed the data, so two requests both pass the check and both write: you oversell and lose an update. Fix it by moving the condition into the write and checking the row count, or by locking the row before reading.
:::

### Mid

:::interview[Write the SQL that holds inventory on a counter correctly under concurrency]{level=mid}
`UPDATE flight_inventory SET booked = booked + :q WHERE flight_id = :f AND fare_class = :c AND booked + :q <= sell_limit`, then check the row count: 1 means held, 0 means sold out. Don't SELECT first and UPDATE afterwards (check-then-act). It's correct because PostgreSQL re-evaluates the WHERE on the new version after waiting for the lock, and a MySQL UPDATE is a current read.
:::

:::interview[When do you use SKIP LOCKED, and what's the trap?]{level=mid}
When "any row will do": auto-assigning seats, job queues with many workers. Each transaction skips locked rows instead of waiting, so they don't queue on the first few rows. The trap: it also skips rows locked by transactions that are about to roll back, so it can report sold out when seats will be free a moment later; double-check with a non-locking count. Don't use it for "exactly seat 12A".
:::

:::interview[Two customers pick the same two seats. How do you avoid a deadlock?]{level=mid}
Lock all the seats you need in one statement in a fixed order (`ORDER BY seat_code FOR UPDATE`), then do a conditional UPDATE on `status = 'AVAILABLE'` and compare row counts. Locking one by one in click order locks crosswise. Keep a retry for deadlock errors, because other code paths may lock in a different order.
:::

### Senior

:::interview[A few hundred people book the same Tết holiday flight at once. How does your design cope?]{level=senior}
The load concentrates on one flight, so the problem is contention, not total throughput. Keep the hold transaction tiny (only the conditional UPDATE and INSERTs, pricing and external calls before it, side effects via an outbox), and set a `lock_timeout`. With per-seat rows, contention spreads over seats; auto-assignment uses SKIP LOCKED. With a counter, the ceiling is about one over the lock hold time; if measurements show that's not enough, hold in Redis with a TTL first and write to the DB afterwards, or put a virtual waiting room in front of the booking page. Measure with a load test aimed at one flight, not spread evenly.
:::

:::interview[Which layers do you use to guarantee a seat is never sold to two people?]{level=senior}
Application: conditional UPDATE on status and a row-count check. Schema: the primary key `(flight_id, seat_code)` on seat inventory, a CHECK tying status to `booking_id`, and a partial unique index on `(flight_id, seat_code)` for active tickets. Operations: periodic reconciliation queries looking for seats with two tickets or tickets that disagree with seat status, with alerts. Never trust a single layer, because some batch job or manual script will bypass the code.
:::

:::interview[When is a periodic job good enough for hold expiry, and when do you need second-level precision?]{level=senior}
A job every minute is simple and keeps indexes tidy; it's fine when a seat being "held" for up to an extra minute doesn't matter. When a flight is selling out or holds are short (a few minutes), add the lazy "HELD but held_until < now() counts as free" condition to the hold statement so nobody is turned away wrongly. Either way, before releasing a booking that's waiting for payment, check that no payment is in flight, or a customer will pay for a seat that's already been sold to someone else.
:::

:::interview[Why is a conditional UPDATE correct at READ COMMITTED without taking a lock first?]{level=senior}
The UPDATE locks the row it modifies. On PostgreSQL, if the row is being modified by another transaction, the UPDATE waits for it to finish and re-evaluates the WHERE against the new version (EvalPlanQual): if the condition no longer holds, the row is skipped and the affected count is 0. On MySQL InnoDB, an UPDATE always reads the latest committed version (a current read) and locks it. Because the check and the write happen in one statement against the latest version, there's no gap between reading and writing. At PostgreSQL's SERIALIZABLE or REPEATABLE READ, instead of re-evaluating, the transaction gets a serialization error and must retry.
:::

## Useful phrases for interviews

- "Check-then-act in application code oversells, even inside a transaction, because a plain SELECT doesn't lock anything."
- "I fold the check into the write with a conditional update and look at the affected row count."
- "With a single counter per flight, the throughput ceiling is roughly one over the lock hold time, so the transaction has to be tiny."
- "For auto-assignment I use SKIP LOCKED, and if it comes back short I run a non-locking count before telling the user it's sold out."
- "When a customer picks several seats, I lock them in one statement in sorted order to avoid deadlocks."
- "I still keep a retry for deadlock and serialization errors, because some other code path might lock in a different order."
- "Expired holds are released by a batched job using SKIP LOCKED, so several pods can share the work."
- "I don't rely on one layer: the application, the schema constraints and a reconciliation query each catch different failures."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
