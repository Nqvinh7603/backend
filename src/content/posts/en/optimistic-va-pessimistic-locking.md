---
title: "Optimistic or pessimistic locking: measured on a 100-seat booking"
description: "Pessimistic locking, optimistic locking (version), conditional updates and a Redis lock with a fencing token, measured on a 100-seat flight with 400 concurrent requests on MySQL 8.4: which are correct, which are fast, which turn people away for no reason; plus locking best practices and the four conditions for deadlock."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [optimistic-locking, pessimistic-locking, conditional-update, fencing-token, deadlock]
---

> **Transactions and locking in depth** series: [1. Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log) · [2. Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim) · [3. Locks in InnoDB](/en/posts/innodb-lock-va-data-locks) · **4. Optimistic, pessimistic and the booking lab**

When many requests change the same row, should you lock first (pessimistic), detect conflicts at write time (optimistic), fold the check into the write (conditional update), or queue requests with a distributed lock? This post measures all four on a 100-seat flight with 400 concurrent requests. Read [part 3](/en/posts/innodb-lock-va-data-locks) and [transactions, isolation levels and locking](/en/posts/transaction-isolation-locking) (retries) first.

:::summary
- Pessimistic: lock first, the second request **waits**. Optimistic: check `version` on write, the second request **fails** and retries.
- Choose by contention: low means optimistic, a hot row means pessimistic or a conditional update.
- Seat counter: `UPDATE ... WHERE available_seats > 0` is the default, correct and fastest (203 ms, 0 retries).
- Trap #1: optimistic locking on a hot row causes a retry storm; 176 of 400 customers rejected **while seats were left**.
- A distributed lock has a TTL and sometimes expires mid-flight: always keep `version` as a fencing token (without it: 311 tickets for 100 seats).
- `synchronized` only locks within one JVM; data in the database must be locked in the database.
- Deadlocks are prevented by a fixed lock order (lower id first), not by "subtract first, add later".

**Picture it:** pessimistic is queuing at the counter; optimistic is everyone rushing the counter and latecomers told "start over"; a conditional update is a machine that only dispenses while tickets remain.
:::

**At a glance:**

```mermaid
flowchart TD
  A{"Contention level?"} -->|"Low"| B["Optimistic: check version"]
  A -->|"Hot row"| C["Pessimistic: others wait"]
  A -->|"Seat counter"| D["Conditional UPDATE"]
  A -->|"Many instances"| G["Distributed lock with TTL"]
  B --> E["Fail, then retry"]
  C --> F["Lock in fixed id order"]
  G --> H["Add version as fencing"]
```

::::sheet
### Pessimistic versus optimistic
They differ in who pays on a conflict: **pessimistic** locks first, so the second request **waits**; **optimistic** does not lock on read, so the second request **fails** and retries.

| | Pessimistic | Optimistic |
| --- | --- | --- |
| How | `SELECT ... FOR UPDATE` | Check a `version` column on write |
| Fits | Hot rows, costly retries | Low contention, read-heavy |
| Risk | Deadlocks, drained pool | Retry storm, false rejections |

### Optimistic locking with a version
The write is a **compare-and-swap**: it only writes while `version` still equals the value you read. In JPA, `@Version` is all you need.

```sql
UPDATE flight
SET available_seats = 99, version = version + 1
WHERE id = 1 AND version = 7;
-- 1 row: you won
-- 0 rows: someone changed it first, retry
```

### What to use for a seat counter
Measured on 100 seats with 400 concurrent requests: a **conditional update** (`WHERE available_seats > 0`) is correct and fastest, because the check and the write are one statement.

| Strategy | Result | Time |
| --- | --- | --- |
| Naive read then write | Sold 400 tickets, wrong | 571 ms |
| `FOR UPDATE` | Correct, 0 retries | 266 ms |
| Conditional `UPDATE` | Correct, 0 retries | 203 ms |
| Optimistic, 5 attempts | 176 customers falsely rejected | 484 ms |

### Distributed locks need fencing
A Redis lock has a **TTL**, so it can expire mid-flight (GC pause, slow network). The `version` in the database is a **fencing token**: it blocks the write of whoever lost the lock.

```mermaid
flowchart TD
  A["A holds the Redis lock"] --> B["GC pause, TTL expires"]
  B --> C["B takes the lock, writes first"]
  C --> D["A wakes up, writes too"]
  D --> E{"Version check?"}
  E -->|"No"| F["311 tickets for 100 seats"]
  E -->|"Yes"| G["DB rejects A, exactly 100"]
```

### Preventing deadlocks
A deadlock needs all four Coffman conditions; breaking **circular wait** is the easiest.

- Lock in a fixed order: lower id first, whatever the direction.
- Take all locks in one statement: `ORDER BY id FOR UPDATE`.
- Still keep a retry loop for error 1213.
- "Subtract first, add later" is a business rule, not deadlock prevention.

### Remember
- Pessimistic: the second request waits. Optimistic: it fails and retries.
- Single-row counter: a conditional `UPDATE` is the default.
- Always pair a distributed lock with `version` at the final write.
- `synchronized` locks within one JVM, not the database.
### Interview points
- When to choose optimistic? → Low contention; hot rows need pessimistic or conditional updates.
- Why both a lock and a version? → Locks expire; the version blocks the stale holder.
- Why not a timestamp as version? → Same-second collisions, and clocks can run backwards.
### Common mistakes
- Optimistic locking on a hot row: retry storm, customers rejected while seats remain.
- Believing optimistic never deadlocks: the `UPDATE` still holds an X lock until commit.
- Putting the retry inside `@Transactional` instead of wrapping the transaction.
::::

::::lab
**Task:** Let a user edit the daily transfer limit (Phase 1, `wallet-service`) without two tabs overwriting each other: the version travels over HTTP in `ETag` and `If-Match`.

**Write yourself:** `GET`/`PUT /accounts/{id}/limit`, the version check, the `412`/`428` errors, the test · **Agent may help with:** the `daily_limit` migration, DTOs.

1. Add `@Version` (if missing) and `dailyLimit` to `Account`.
2. Write `GET /accounts/{id}/limit` with an `ETag: "<version>"` header.
3. Write `PUT /accounts/{id}/limit` requiring `If-Match`: missing gives `428`, a stale version gives `412`.
4. Write a test: tabs A and B both GET; A PUTs 5 000 000, B PUTs 2 000 000 with the same old ETag; print statuses and the DB.
5. Fire 20 concurrent PUTs with the same `If-Match: "0"`: exactly one must get `200`.

### What you should see
```text
tab A GET                    -> 200 ETag "0"
tab B GET                    -> 200 ETag "0"
tab A PUT If-Match "0"       -> 200 ETag "1"
tab B PUT If-Match "0"       -> 412 account 1 is at version 1, you edited version 0
PUT without If-Match         -> 428 send If-Match with the ETag you got from GET
db: 5000000.00 v1
20 concurrent PUT If-Match "0" -> {200=1, 412=19}  db: 1000019.00 v1
```

### Break it
Let the PUT run when the client sends no `If-Match`: A then B both get `200`, the DB holds `2000000.00 v2`, A's 5 000 000 is gone and nobody knows. Also: one `POST /transfers` between GET and PUT makes the PUT get `412` though nobody touched the limit, because balance and limit share one `version`.

### Questions the agent asks you
- Why not hold `SELECT ... FOR UPDATE` while the user edits the form?
- You compare versions by hand; why is `@Version` still needed?
- A transfer causes a false `412`; how would you split the version?
::::

## 1. Pessimistic and optimistic locking

**Key idea:** pessimistic locking locks first, so the second request waits; optimistic locking only checks at write time, so the second request fails and retries.

```sql
SELECT available_seats, version FROM flight WHERE id = 1;          -- 100, version 7
UPDATE flight SET available_seats = 99, version = version + 1
WHERE id = 1 AND version = 7;                                      -- 1 row: you won; 0 rows: someone got there first
```

JPA: a `@Version` field; Hibernate adds `AND version = ?` and throws `OptimisticLockException` on 0 rows (Spring: `ObjectOptimisticLockingFailureException`).

:::tradeoff[Optimistic or pessimistic: choose by contention, not by taste]{level=senior}
| | Pessimistic (`FOR UPDATE`) | Optimistic (`version`) |
| --- | --- | --- |
| Tools | `SELECT ... FOR UPDATE`/`FOR SHARE`, `synchronized`, `ReentrantLock` | Compare-and-swap (compare first, change only if it still matches) on `version` |
| On conflict | The second request **waits** | The second request **fails**, re-reads and retries |
| Fits | High contention, retries are expensive | Low contention, read-heavy |
| Cost with no conflict | You still pay for holding the lock | Close to zero |
| Spans several HTTP requests | No (the lock dies with the transaction) | Yes (send `version` like an ETag) |
| Risks | Deadlocks, pool exhaustion | Retry storms, false rejections |

Hot `flight` row: optimistic needed 1,028 retries, 176 of 400 gave up after 5 attempts; pessimistic needed 0 retries.
:::

:::pitfall[Optimistic locking doesn't mean no locks and no deadlocks]{level=senior}
`UPDATE ... WHERE version = ?` still holds an X lock (write lock) on the row until commit. Updating **several** versioned rows in different orders (two legs of a connecting flight) still deadlocks.
:::

::::deep[Timestamps as versions, and locks on write]
:::pitfall[Using a timestamp instead of a version for optimistic locking can miss conflicts]{level=mid}
A timestamp is not recommended as the version, because:

- `TIMESTAMP`/`DATETIME` columns default to one-second precision: two updates within the same second produce the same value, and the conflict slips through.
- If the application sets the time, clocks differ between machines and can even go backwards when NTP corrects them.

An ever-increasing integer `version` has none of these problems. A timestamp is only tolerable if the database assigns it with microsecond precision.
:::

- "No locks" in optimistic locking is only true for the read-and-think phase; the rule of locking in a fixed order still applies.
- In the booking lab, the best option for a counter is a conditional `UPDATE`.
- **Database locks are not programming-language locks:** `synchronized` only works inside one JVM; two instances behind a load balancer means two independent locks, and the race condition is back.
- Pessimistic assumes conflicts will happen, optimistic assumes they are rare. Full risks: pessimistic exhausts the pool when locks are held long; optimistic rejects users while stock remains.
::::

## 2. Best practices

**Key idea:** lock little, briefly, through the primary key; with a distributed lock, still keep `version` in the database as the last line of defence.

| Best practice | Why |
| --- | --- |
| Subtract first, add later | Run the conditional debit (`amount >= x`) first; not enough money stops you before touching the receiving account |
| Lock through the primary key | A single record lock at both RR and RC ([part 3](/en/posts/innodb-lock-va-data-locks)) |
| Avoid `UPDATE`s that filter on a non-unique secondary index | Two sets of locks plus gap locks; `SELECT` the ids, then `UPDATE ... WHERE id IN (...)` |
| Examine the real locks | Run it in a transaction, read `data_locks` |
| Prefer optimistic locking | When contention is low (editing a profile, an unpaid order) |
| Distributed lock + optimistic | The lock queues requests before the DB; `version` is the **fencing token** that rejects whoever lost the lock |

:::pitfall["Subtract first, add later" does not prevent deadlocks]{level=senior}
A→B and B→A both "subtract first": T1 locks A, T2 locks B, then each asks for the other; InnoDB rolls one back (error 1213). The fix: **lock in a fixed order** (lower id first, whatever the direction).
:::

::::deep[Each best practice in detail]
- **Subtract first:** fewer locks held for nothing, and money never "appears" at B before leaving A. It's a rule about business logic and how many locks you hold, not about lock order.
- **A fixed lock order** breaks the "circular wait" condition: T1 asking for B while T2 asks for A is a cycle.
- **Non-unique secondary index:** gap locks lock the gaps between values ([part 3](/en/posts/innodb-lock-va-data-locks)). When you split into `SELECT` then `UPDATE`, **repeat the business condition** in the `WHERE`, because data may change between the two steps. It's an optimization for hot tables, not a ban.
- **Lock through the primary key:** [part 3](/en/posts/innodb-lock-va-data-locks) measured an equality match on the primary key.
- **Examine the locks** before putting a statement on a hot path.
- **A distributed lock** (Redis, for example) also protects work outside the DB, but it can expire mid-flight (a GC pause, a short TTL, a slow network). The exercise measures exactly this; the post [reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review) analyses how to implement the Redis lock.
::::

## Exercises

### Exercise 1: Flight booking with several locking strategies

**Task:** implement booking in two steps: create a booking and decrement the flight's available seats. The basic version uses pessimistic locking in the database; the advanced version combines optimistic locking (a version column) with a distributed lock.

**Setup:** 7 strategies on the same harness: a 100-seat flight, 400 requests each booking 1 seat, 32 threads, one connection per thread; MySQL 8.4.11 and Redis 7 in Docker, Java 21 + JDBC. Invariant: `bookings + seats left = 100` and `seats left >= 0`.

Results of one run (numbers vary between runs; the trends are stable):

| Strategy | Bookings | Seats left | Invariant | Sold out | Gave up | Retries | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1. Naive read-then-write | **400** | 87 | **BROKEN** | 0 | 0 | 0 | 571 ms |
| 2. Pessimistic `FOR UPDATE` | 100 | 0 | OK | 300 | 0 | 0 | 266 ms |
| 3. Conditional `UPDATE` | 100 | 0 | OK | 300 | 0 | 0 | **203 ms** |
| 4. Optimistic (5 attempts) | 100 | 0 | OK | 124 | **176** | 1,028 | 484 ms |
| 5. Redis lock + optimistic | 100 | 0 | OK | 300 | 0 | 0 | 472 ms |
| 6. Redis TTL 5 ms, no version | **311** | 0 | **BROKEN** | 89 | 0 | 0 | 1,997 ms |
| 7. Redis TTL 5 ms + version | 100 | 0 | OK | 89 | 211 | 1,257 | 2,351 ms |

Three things to remember: naive sold 400 tickets for 100 seats, optimistic wrongly turned away 176 customers, and when the lock expires mid-flight (6, 7) only `version` keeps the invariant.

::::deep[Solution to Exercise 1: JDBC code for the strategies and a row-by-row analysis]
```java
// 2. Pessimistic: lock the flight row while deciding
static Outcome pessimistic(Connection c, long flightId, long userId) throws SQLException {
    c.setAutoCommit(false);
    try {
        int available = queryInt(c, "SELECT available_seats FROM flight WHERE id = ? FOR UPDATE", flightId);
        if (available <= 0) { c.rollback(); return Outcome.SOLD_OUT; }
        update(c, "UPDATE flight SET available_seats = available_seats - 1 WHERE id = ?", flightId);
        update(c, "INSERT INTO booking(flight_id, user_id) VALUES (?, ?)", flightId, userId);
        c.commit();
        return Outcome.BOOKED;
    } catch (SQLException e) { c.rollback(); throw e; }
}

// 4. Optimistic: compare the version on write, retry a bounded number of times
static Outcome optimistic(Connection c, long flightId, long userId, int maxAttempts, long workMillis)
        throws SQLException, InterruptedException {
    c.setAutoCommit(false);
    for (int attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            int[] row = queryTwoInts(c, "SELECT available_seats, version FROM flight WHERE id = ?", flightId);
            int available = row[0], version = row[1];
            if (available <= 0) { c.rollback(); return Outcome.SOLD_OUT; }
            if (workMillis > 0) Thread.sleep(workMillis);          // pricing, a slow service call...
            int rows = update(c,
                "UPDATE flight SET available_seats = ?, version = version + 1 WHERE id = ? AND version = ?",
                available - 1, flightId, version);
            if (rows == 1) {
                update(c, "INSERT INTO booking(flight_id, user_id) VALUES (?, ?)", flightId, userId);
                c.commit();
                return Outcome.BOOKED;
            }
            c.rollback();                                           // someone else won: re-read
            Thread.sleep(ThreadLocalRandom.current().nextLong(1, 5L * attempt));
        } catch (SQLException e) { c.rollback(); throw e; }
    }
    return Outcome.GAVE_UP;
}

// 5. Distributed lock (Redis) around it, with the version as a fencing token
static Outcome lockedOptimistic(Connection c, Redis redis, long flightId, long userId,
                                long ttlMillis, long workMillis) throws Exception {
    String key = "lock:flight:" + flightId, token = UUID.randomUUID().toString();
    long deadline = System.currentTimeMillis() + 5_000;
    while (!redis.setNxPx(key, token, ttlMillis)) {                 // SET key token NX PX ttl
        if (System.currentTimeMillis() > deadline) return Outcome.GAVE_UP;
        Thread.sleep(ThreadLocalRandom.current().nextLong(1, 4));
    }
    try {
        return optimistic(c, flightId, userId, 5, workMillis);
    } finally {
        redis.releaseIfOwner(key, token);   // Lua: DEL only if the value is still our token
    }
}
```

The other strategies:

- (1) **naive**: read, then write `available_seats = <value read> - 1`.
- (3) **conditional**: `UPDATE flight SET available_seats = available_seats - 1 WHERE id = ? AND available_seats > 0`, then check the affected rows.
- (6) a Redis lock with a 5 ms TTL while the work takes 10 ms, **without** a version check. (7) like (6) but with the version check.

The Redis client is a minimal RESP class I wrote (`SET ... NX PX` plus a compare-and-delete Lua script).

Row by row:

- **Naive** sold 400 tickets and still reported 87 seats left: overselling and a lost update on the counter at the same time.
- **Pessimistic** is correct and simple; 32 threads queue on one row, but each holds the lock very briefly.
- **Conditional update** is the fastest because the check and the write are one statement, and the lock is held only for the `UPDATE` + `INSERT`. For a counter, this is the default choice.
- **Optimistic**: every winner leaves about 31 losers behind. 176 customers were told "try again later" while **seats were still available** (only 124 got a genuine "sold out"). Exactly what the theory says: optimistic locking is for low contention.
- **Redis lock + optimistic**: zero retries because Redis queued requests first, but twice as slow as the conditional update, and one more system to run. Worth it when the work inside the lock includes things outside the database (calling a partner airline, holding inventory at a third party).
- **6 and 7**: when the lock expires before the work is done, two requests both "hold" it; without a version, 311 tickets were sold. With a version, the database stops it: I counted 324 cases where a request holding the lock (believing it was exclusive) was still rejected by the version check.
::::

:::tradeoff[Seat booking: which mechanism for the seat counter]{level=senior}
| Case | Choose |
| --- | --- |
| Single-row counter | Conditional `UPDATE ... WHERE available_seats > 0`; `FOR UPDATE` when you need to read several things before deciding |
| Low contention, or across several HTTP requests | Optimistic version |
| Exclusive work beyond the DB | Distributed lock + fencing token (version) |
| Beyond what one hot row can take | Change the model, not the kind of lock ([holding seats under concurrency](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)) |
:::

::::deep[Choosing a mechanism for the seat counter]
- Conditional update for a counter: correct, fastest, no retries.
- Optimistic fits editing passenger details, changing seats within your own booking, or when a "version" must survive several HTTP requests. On a hot row it causes retry storms and false rejections.
- Distributed lock: put the fencing token where the final write happens, because a lock with a TTL will sometimes expire mid-flight.
- Change the model when one flight's load exceeds what a single hot row can take: one row per seat, pre-holding in Redis, a virtual waiting room. The post on [airline booking: holding seats under concurrency](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) goes deep on that.
- The same conditional update prevents overselling stock in [the cart and checkout post](/en/posts/gio-hang-va-dat-hang-spring): `UPDATE ... WHERE stock >= :qty` runs in the same transaction that creates the order, and running out rolls the whole order back.
- Retries: see the retry section of [transactions and locking](/en/posts/transaction-isolation-locking).
::::

The retry for optimistic locking wraps the transaction from the **outside** (`TransactionTemplate` in a loop, or `@Retryable` on another bean wrapping the `@Transactional` method).

::::deep[A Spring Boot 3 version of pessimistic locking and the conditional update]
Written with Spring Data JPA, not run; the equivalent logic was run with JDBC above.

```java
public interface FlightRepository extends JpaRepository<Flight, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)              // SELECT ... FOR UPDATE
    @Query("select f from Flight f where f.id = :id")
    Optional<Flight> findForUpdate(@Param("id") long id);

    @Modifying
    @Query("update Flight f set f.availableSeats = f.availableSeats - 1 where f.id = :id and f.availableSeats > 0")
    int decrementIfAvailable(@Param("id") long id);    // conditional update
}

@Entity
class Flight {
    @Id Long id;
    int availableSeats;
    @Version int version;                               // optimistic: Hibernate adds "and version = ?"
}
```
::::

### Exercise 2: The four conditions for deadlock and a simple way to avoid it

**Task:** state the four conditions for a deadlock and derive a simple way to avoid it.

**Short answer:** a deadlock needs all four Coffman conditions; breaking one is enough, and the simplest is **locking in a fixed order** so there is no circular wait.

::::deep[Solution to Exercise 2: the four Coffman conditions and how to break them in a database]
The four conditions: **mutual exclusion** (a lock is held by one party), **hold and wait** (holding one lock while requesting another), **no preemption** (nobody can take a lock away from its holder), and **circular wait**.

| Condition | How to break it in a database |
| --- | --- |
| Circular wait | **Lock in a fixed order**: `SELECT ... WHERE id IN (?, ?) ORDER BY id FOR UPDATE`, transfers always lock the lower id first. The simplest fix. |
| Hold and wait | Take all locks in **one statement** at the start of the transaction, or use a single conditional update instead of read-lock-write in several steps |
| No preemption | The database does this: InnoDB's deadlock detector picks a victim and rolls it back (error 1213); `NOWAIT`/a lock wait timeout lets the waiter give up |
| Mutual exclusion | MVCC: plain reads need no locks, so they never take part in a deadlock |

Example, a connecting-flight booking (two legs are two `flight` rows): lock both with one `ORDER BY id FOR UPDATE` statement, then decrement both. Still keep a retry loop for error 1213, because some other code path might lock in a different order. The post on [race conditions, volatile and deadlocks](/en/posts/race-condition-volatile-deadlock) applies the same four conditions to locks in Java.
::::

## Remember

- [ ] Pessimistic: the second request waits; optimistic: it fails and retries.
- [ ] Single-row counter: a conditional `UPDATE` beats both; optimistic wrongly rejects users on a hot row.
- [ ] A distributed lock always needs `version` as a fencing token (without it: 311 tickets for 100 seats).
- [ ] `synchronized` only locks within one JVM; a timestamp isn't reliable enough as a version.
- [ ] Wrap optimistic retries outside the transaction.
- [ ] The four deadlock conditions; lock in id order, "subtract first, add later" doesn't prevent deadlocks.

## Useful phrases for interviews

- "I pick the locking strategy by contention: optimistic when conflicts are rare, pessimistic or a conditional update when one row is hot."
- "For a counter, I fold the check into the UPDATE and look at the affected row count."
- "Optimistic locking still takes a row lock during the UPDATE; it just doesn't hold one while the user is thinking."
- "On a hot row, optimistic locking turned into a retry storm and rejected customers while seats were still available."
- "A Redis lock can expire under a GC pause, so I keep a version column as a fencing token in the database."
- "Lock ordering by id breaks the circular-wait condition, which is the simplest way to avoid deadlocks."
- "synchronized only protects one JVM; shared data in the database needs a database-level guarantee."
