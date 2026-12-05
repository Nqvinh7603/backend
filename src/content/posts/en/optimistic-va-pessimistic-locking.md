---
title: "Optimistic or pessimistic locking: measured on a 100-seat booking"
description: "Pessimistic locking, optimistic locking (version), conditional updates and a Redis lock with a fencing token, measured on a 100-seat flight with 400 concurrent requests on MySQL 8.4: which are correct, which are fast, which turn people away for no reason; plus locking best practices and the four conditions for deadlock."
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
```mermaid
flowchart TD
  A{"Contention level?"} -->|"Low"| B["Optimistic: check version"]
  A -->|"Hot row"| C["Pessimistic: later callers wait"]
  A -->|"Seat counter"| D["Conditional UPDATE"]
  A -->|"Work outside the DB, many instances"| G["Distributed lock + version"]
```

- Pessimistic: lock first, later callers **wait**. Optimistic: check `version` on write, later callers **fail** and retry.
- Seat counter: `UPDATE ... WHERE available_seats > 0` is the default, correct and fastest (203 ms, 0 retries).
- Trap number one: optimistic on a hot row causes a retry storm; 176/400 customers rejected **while seats remained**.
- A distributed lock has a TTL and can expire mid-work: always pair it with a `version` as a fencing token (without it: 311 tickets for 100 seats).
- Prevent deadlocks by locking in a fixed order (lowest id first), not by "debit first, credit later".

**Read on if:** you must choose how to lock a stock or seat counter.
:::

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

## 1. The problem

A 100-seat flight, 400 simultaneous booking requests. The "read the seat count, write the new number" version sells **400 tickets** and still reports 87 seats left. Adding `synchronized` makes the tests pass, but production runs 3 instances behind a load balancer and the bug returns.

## 2. Key idea

- **Pessimistic**: `SELECT ... FOR UPDATE` locks the row; later callers wait until commit.
- **Optimistic**: read `version`, write `... WHERE id = ? AND version = 7`; 0 rows means someone changed it first, so re-read and retry. JPA: a `@Version` field, failing with `OptimisticLockException`.
- **Conditional update**: check and write in **one statement**: `UPDATE flight SET available_seats = available_seats - 1 WHERE id = ? AND available_seats > 0`, then look at the affected row count.

### 2.1 Measured: 100 seats, 400 requests, 32 threads (MySQL 8.4)

| Strategy | Bookings | Correct? | Wrongly rejected | Retries | Time |
| --- | --- | --- | --- | --- | --- |
| Naive read-then-write | **400** | no | 0 | 0 | 571 ms |
| Pessimistic `FOR UPDATE` | 100 | yes | 0 | 0 | 266 ms |
| Conditional `UPDATE` | 100 | yes | 0 | 0 | **203 ms** |
| Optimistic (5 attempts) | 100 | yes | **176** | 1,028 | 484 ms |
| Redis lock TTL 5 ms, no version | **311** | no | 0 | 0 | 1,997 ms |
| Redis lock TTL 5 ms + version | 100 | yes | 211 | 1,257 | 2,351 ms |

| Mechanism | Use when | Don't use when |
| --- | --- | --- |
| Conditional `UPDATE` | single-row counters: stock, seats | the decision needs several reads first |
| Pessimistic | read several things then decide, high contention | holding the lock across an external API call |
| Optimistic `version` | low contention; versions across HTTP requests (like an ETag) | hot rows: retry storms |
| Distributed lock + version | exclusive work that extends beyond the DB | just to protect one DB row |

Optimistic still takes locks: `UPDATE ... WHERE version = ?` holds a write lock until commit, and can still deadlock.

## 3. In Java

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

Retries for optimistic locking wrap **outside** the transaction. Don't use a timestamp as the version: two writes in the same second slip through.

::::deep[Deadlocks and best practices]
- **The four Coffman conditions**: mutual exclusion, hold and wait, no preemption, circular wait. Breaking one is enough.
- **Locking in a fixed order** breaks circular wait: `SELECT ... WHERE id IN (?, ?) ORDER BY id FOR UPDATE`. "Debit first, credit later" doesn't: A→B and B→A both debiting first still lock crosswise, and InnoDB rolls one back (error 1213).
- **Lock through the primary key**: just one record lock. An `UPDATE` filtered on a non-unique secondary index locks gaps too; `SELECT` the ids first, then `UPDATE ... WHERE id IN (...)`, repeating the business condition in the `WHERE`.
- **A distributed lock** (Redis) can expire mid-work (GC pause, short TTL): two requests both "hold" it. A `version` at the final write is the **fencing token** that stops whoever lost the lock.
- Keep a retry loop for error 1213, since other code may lock in a different order.
::::

## 4. Working with AI

**Delegate to AI:** a 400-concurrent-request harness, tests for the invariant `bookings + seats left = 100`.

**Check yourself:**

- [ ] No "read, then write the computed value" for counters; use a conditional update.
- [ ] No `synchronized` protecting data that lives in the database.
- [ ] Optimistic retries sit outside `@Transactional`, bounded and with jitter.
- [ ] Every distributed lock comes with a `version` or a condition on the write.

## 5. Exercises

### Exercise 1: Review "overselling prevented with a Redis lock"

AI wrote: take a Redis lock `SET lock:flight:1 token NX PX 5000`, read the seats, call the airline's hold API (usually 200 ms, 8 s when slow), write `available_seats = ?`, then delete the lock. Description: "the lock is exclusive so overselling is impossible". Find the bugs and fix them.

::::deep[Solution to Exercise 1]
- When the API takes 8 s, the 5 s TTL expires mid-work; another request takes the lock, both read and write: overselling (measured at 311 tickets for 100 seats).
- Deleting with a plain `DEL` can remove someone else's lock; compare the token (Lua compare-and-delete).
- Fix: the write protects itself: `UPDATE ... SET available_seats = available_seats - 1 WHERE id = ? AND available_seats > 0` (or `AND version = ?`). The lock only reduces contention; it isn't the last line of defence.
- Test: TTL 5 ms, 10 ms of work inside, 400 requests: the invariant still holds.
::::

### Exercise 2: Optimistic or pessimistic?

(a) Editing a customer profile where users keep the form open 5 minutes. (b) Transferring money between two accounts. (c) A flash sale of 1,000 slots with 50,000 requests in 10 seconds. Choose a mechanism for each.

::::deep[Solution to Exercise 2]
- **(a) Optimistic**: low contention, and a lock can't live for 5 minutes across two HTTP requests. Send the `version` like an ETag, return 409 if someone else changed it.
- **(b) Pessimistic** on both rows in id order (`ORDER BY id FOR UPDATE`), or a conditional update `WHERE balance >= :amount` on the debit side; retry on error 1213.
- **(c) Conditional update** for the counter; at 50,000 requests in 10 s a single hot row chokes, so change the model: reserve slots in Redis first (`DECR`), queue, then write to the DB.
::::

## Summary

- Pessimistic: later callers wait; optimistic: later callers fail and retry.
- Single-row counters: a conditional `UPDATE`, correct and fastest.
- Optimistic on a hot row turns customers away while stock remains.
- A distributed lock always needs a `version` as a fencing token.
- Lock multiple rows in id order; `synchronized` only locks one JVM.

Further reading: [Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review).

## Useful phrases for interviews

- "I pick the locking strategy by contention: optimistic when conflicts are rare, pessimistic or a conditional update when one row is hot."
- "For a counter, I fold the check into the UPDATE and look at the affected row count."
- "Optimistic locking still takes a row lock during the UPDATE; it just doesn't hold one while the user is thinking."
- "On a hot row, optimistic locking turned into a retry storm and rejected customers while seats were still available."
- "A Redis lock can expire under a GC pause, so I keep a version column as a fencing token in the database."
- "Lock ordering by id breaks the circular-wait condition, which is the simplest way to avoid deadlocks."
- "synchronized only protects one JVM; shared data in the database needs a database-level guarantee."
