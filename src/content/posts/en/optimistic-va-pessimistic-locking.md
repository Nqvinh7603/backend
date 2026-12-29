---
title: "Optimistic or pessimistic locking: measured on a 100-seat booking"
description: "A 100-seat flight and 400 people booking at once. Trying synchronized, FOR UPDATE, a conditional UPDATE, a version column and a Redis lock in turn on MySQL 8.4, to see which ones sell exactly 100 tickets and which one turns people away while seats are left."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [optimistic-locking, pessimistic-locking, conditional-update, fencing-token, deadlock]
---

> **Transactions and locking in depth** series: [1. Transactions from the inside](/en/posts/transaction-ben-trong-mvcc-undo-log) · [2. Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim) · [3. Locks in InnoDB](/en/posts/innodb-lock-va-data-locks) · **4. Optimistic, pessimistic and the booking lab**

:::summary
For a single number such as free seats or stock, put the check and the decrement in one `UPDATE` and look at how many rows it changed. If you have to read several things before deciding, lock the row with `FOR UPDATE`. A `version` column suits places where two people rarely edit the same thing, like a profile form. A Redis lock can expire halfway through the work, so the write to the database still has to check for itself.
:::

::::sheet
### Pessimistic versus optimistic locking
**Pessimistic locking** locks the row first, so the second request waits. **Optimistic locking** does not lock on read, so the second writer fails and has to retry.

| | Pessimistic | Optimistic |
| --- | --- | --- |
| How | `SELECT ... FOR UPDATE` | Check a `version` column on write |
| Fits | Many requests updating one row | Low contention, read-heavy |
| Risk | Deadlocks, exhausted connection pool | Many retries, rejections while seats remain |

### Optimistic locking with a version column
The `UPDATE` only writes while `version` still equals the value you read, which is called compare-and-swap. In JPA, `@Version` is all you need.

```sql
UPDATE flight
SET available_seats = 99, version = version + 1
WHERE id = 1 AND version = 7;
-- 1 row: you won
-- 0 rows: someone changed it first, retry
```

### Decrementing seats with a conditional UPDATE
With 100 seats and 400 concurrent requests, a **conditional update** (`WHERE available_seats > 0`) is correct and fastest, because the check and the write are one statement.

| Strategy | Result | Time |
| --- | --- | --- |
| Read then write, no lock | Sold 400 tickets, wrong | 571 ms |
| `FOR UPDATE` | Correct, 0 retries | 266 ms |
| Conditional `UPDATE` | Correct, 0 retries | 203 ms |
| Optimistic, 5 attempts | Correct, 176 customers rejected while seats remained | 484 ms |

### Redis distributed locks need a fencing token
A Redis lock has a TTL, so a long GC pause or slow network can make it expire midway. The `version` column is a **fencing token** that blocks the write of a request that lost the lock.

```mermaid
flowchart TD
  A["A holds the Redis lock"] --> B["GC pause, TTL expires"]
  B --> C["B takes the lock, writes first"]
  C --> D["A wakes up, writes too"]
  D --> E{"Version check?"}
  E -->|"No"| F["311 tickets for 100 seats"]
  E -->|"Yes"| G["DB rejects A, exactly 100"]
```

### Preventing deadlocks by locking in id order
A deadlock needs all four Coffman conditions, and circular wait is the easiest one to break.

- Always lock the lower id first, whatever the transfer direction.
- Take all locks in one `ORDER BY id FOR UPDATE` statement.
- Still retry on error 1213.
- A "subtract first, add later" rule does not prevent deadlocks.

### Remember
- Pessimistic makes the second request wait; optimistic makes it retry.
- For a counter on one row, try a conditional `UPDATE` first.
- With a distributed lock, the final write must still check `version`.
- `synchronized` locks within one JVM, not the database.
### Interview points
- When to choose optimistic? → When contention is low. If many requests update one row, use pessimistic locking or a conditional update.
- Why both a lock and a version? → A lock can expire; the version blocks a request that lost it.
- Why not a timestamp as version? → Two writes can share a second, and clocks can run backwards.
### Common mistakes
- Using optimistic locking when many requests update one row, so customers are rejected while seats remain.
- Believing optimistic never deadlocks, when the `UPDATE` still holds an X lock until commit.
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

A flight has 100 seats, and 400 booking requests arrive at the same moment. The code reads how many seats are left, sees more than 0, subtracts 1 and writes the new number back. When it finishes, the booking table holds 400 tickets and the seat column still says 87 are free.

Many requests read the same number and overwrote each other. The fixes below were all measured on this same job, with 32 threads on MySQL 8.4.

## synchronized only locks within one JVM

The first idea many people have is to put `synchronized` on the booking method. The test passes. Production runs three instances and oversells again, because each JVM has its own lock and knows nothing about the other two. The seats live in the database, so the locking has to happen there too.

## SELECT FOR UPDATE makes later requests wait

`SELECT ... FOR UPDATE` reads a row and keeps it locked until the transaction ends. A second request has to wait, and when its turn comes it sees the reduced number. This is called pessimistic locking. It sold exactly 100 tickets, nobody had to retry, and it took 266 ms.

The downside is that every waiting request holds a connection. If you call the airline's API while holding the lock and it takes 8 seconds to answer, every request behind you waits another 8 seconds.

## A conditional UPDATE checks and decrements in one statement

If all you do is count seats, you don't need to lock first:

```java
public interface FlightRepository extends JpaRepository<Flight, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)              // SELECT ... FOR UPDATE
    @Query("select f from Flight f where f.id = :id")
    Optional<Flight> findForUpdate(@Param("id") long id);

    @Modifying
    @Query("update Flight f set f.availableSeats = f.availableSeats - 1 where f.id = :id and f.availableSeats > 0")
    int decrementIfAvailable(@Param("id") long id);    // 1: booked; 0: sold out
}

@Entity
class Flight {
    @Id Long id;
    int availableSeats;
    @Version int version;                               // Hibernate adds "and version = ?" on write
}
```

`decrementIfAvailable` returns 1 when the seat is yours and 0 when the flight is full, and no other request can get in between the check and the decrement. Exactly 100 tickets in 203 ms, the fastest of the lot. For stock, seats or the remaining uses of a discount code, I try this first. When you need to read a few more tables before you know whether the booking is allowed, go back to `findForUpdate`.

One thing to watch: a hand-written `update` does not bump `version`. If other code edits the flight through the entity and relies on `@Version`, add `f.version = f.version + 1` to this statement.

## Optimistic locking rejects customers under heavy contention

The `@Version` field above is the third approach, optimistic locking. Nothing is locked on read. On write, if somebody changed the row first, `version` no longer matches, the statement changes 0 rows and you get an `OptimisticLockException`. Read again, try again.

Used for selling tickets, it still sold exactly 100, but 176 customers got an error while there were seats available. Only one writer wins each round, everybody else starts over, and after five failed attempts they get an error. That added up to 1,028 retries and 484 ms.

Where it fits is a customer profile form that stays open for five minutes before someone hits save, and that two people rarely edit at once. Keep the retry loop outside the transaction, and don't use a last-modified time as the `version`, because two writes in the same second can carry the same value and overwrite each other.

## A Redis lock that expires midway oversells seats

Some teams put a lock in Redis in front of the database. It needs an expiry time (TTL) so that it frees itself if the machine holding it dies. For this measurement the TTL was 5 ms, shorter than the work inside, and it sold 311 tickets. The holder wasn't done when the lock expired, someone else took it, and both of them wrote. With a 5-second TTL, a long garbage collection pause or a slow network causes the same bug, only less often.

Adding `version` to the write brings it back to exactly 100 tickets, because the write from a request that lost the lock changes 0 rows. The `version` column is doing the job of a fencing token here. It cost 2,351 ms and 211 customers wrongly turned away, so don't bring in a Redis lock just to protect one database row. It is worth using when the exclusive work lives outside the database, see [reviewing a Redis distributed lock](https://steelreed.com/en/posts/redis-distributed-lock-review/).

## Locking two rows in id order to avoid deadlocks

An sends money to Binh just as Binh sends money to An. Each side locks the sender's account and waits for the other one, and InnoDB has to kill one of them with error 1213. Locking in id order solves it: `SELECT ... WHERE id IN (?, ?) ORDER BY id FOR UPDATE`. A `version` column doesn't save you here, because every `UPDATE` holds its row lock until commit. The retry loop for error 1213 is written out in [the transaction post](https://steelreed.com/en/posts/transaction-isolation-locking/).

## Exercises

### Exercise 1: Find the bugs in booking code that uses a Redis lock

You asked an AI for the booking code and got this: take a Redis lock `SET lock:flight:1 token NX PX 5000`, read the seats, call the airline's hold API (usually 200 ms, 8 seconds on a slow day), write `available_seats = ?`, then delete the lock. It adds "the lock is exclusive, so overselling is impossible". Find the bugs and fix them.

::::deep[Solution to Exercise 1]
On the day the API takes 8 seconds, the 5-second lock expires midway. Another request gets the lock, both read, both write, and you oversell.

When the work is done, the code removes the lock with a plain `DEL`, so it may delete someone else's lock. Compare the token before deleting, inside one Lua script.

Fix the write first: `UPDATE ... SET available_seats = available_seats - 1 WHERE id = ? AND available_seats > 0`, or add `AND version = ?`. With that in place, the lock is only there to line requests up and cut down on conflicts.

Test: a 5 ms TTL, 10 ms of work inside, 400 requests. Bookings plus seats left must always equal 100.
::::

### Exercise 2: Choosing optimistic or pessimistic locking

(a) Editing a customer profile, where the user keeps the form open for 5 minutes and then saves. (b) Moving money between two accounts. (c) A flash sale of 1,000 slots with 50,000 requests in 10 seconds. Pick a way of locking for each.

::::deep[Solution to Exercise 2]
(a) Optimistic. Two people rarely edit the same profile, and a row lock can't survive between two HTTP requests 5 minutes apart. Return `version` as an `ETag`, have the client send it back in `If-Match`, and answer 412 when it doesn't match.

(b) Pessimistic on both rows, in id order. Or let the debit side use an `UPDATE` with `WHERE balance >= :amount`. Either way, retry on error 1213.

(c) A conditional `UPDATE` is correct, but 50,000 requests on one row in 10 seconds will be a bottleneck. Reserve slots in Redis first with `DECR`, put the winners in a queue, and write to the database from there.
::::

## Useful phrases for interviews

- "I pick the locking strategy by contention: optimistic when conflicts are rare, pessimistic or a conditional update when one row is hot."
- "For a counter, I fold the check into the UPDATE and look at the affected row count."
- "Optimistic locking still takes a row lock during the UPDATE; it just doesn't hold one while the user is thinking."
- "On a hot row, optimistic locking turned into a retry storm and rejected customers while seats were still available."
- "A Redis lock can expire under a GC pause, so I keep a version column as a fencing token in the database."
- "Lock ordering by id breaks the circular-wait condition, which is the simplest way to avoid deadlocks."
- "synchronized only protects one JVM; shared data in the database needs a database-level guarantee."
