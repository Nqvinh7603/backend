---
title: "The hotel booking example: APIs, preventing overbooking and the Spring Boot plan"
description: "20 threads compete for the last room and 3 of them get it. This post fixes that with one conditional UPDATE, handles an app that sends the same request twice, then writes a multi-threaded test to be sure the bug is gone."
date: 2026-11-17
area: system-design
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [overbooking, idempotency-key, conditional-update, testcontainers, archunit, n-plus-1]
coverIcon: "springboot"
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · **2. APIs and overbooking** · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

:::summary
Reading the number of rooms and then subtracting leaves a gap where someone else can slip in, so put both into one conditional `UPDATE` and compare the changed rows with the number of nights. A repeated request is stopped by a unique key in the database and gets the existing booking back. You can only trust either of them with a multi-threaded test on the same kind of database you run in production.
:::

::::sheet
### The two key APIs
Search is a **`GET` with query parameters** (read-only, cacheable, shareable). Booking is **`POST /bookings`** with an `Idempotency-Key` header.

| API | Success | Main errors |
| --- | --- | --- |
| `GET /api/v1/hotels?city=&sleeps=…` | 200 | 400 |
| `GET /api/v1/hotels/{hotelId}` | 200 | 404 |
| `POST /api/v1/bookings` | 201 + `Location` | 409 sold out |

### Preventing overbooking
Check-then-act (read "a room is left", then write) lets two requests through. Fold the check and the decrement into **one conditional UPDATE** over every night.

```sql
UPDATE room_inventory
SET    booked_rooms = booked_rooms + :qty
WHERE  room_type_id = :roomTypeId
  AND  stay_date >= :checkin
  AND  stay_date <  :checkout
  AND  total_rooms - booked_rooms >= :qty;
-- rows == nights, otherwise roll back
```

### The booking flow
Everything runs in one `@Transactional`; throwing a `RuntimeException` rolls back the nights already taken. The real idempotency guard is **`UNIQUE (user_id, idempotency_key)`**.

```mermaid
flowchart TD
  A["POST /bookings + Idempotency-Key"] --> B{"Booking for this key?"}
  B -->|"Yes"| C["Return existing booking"]
  B -->|"No"| D["Conditional UPDATE"]
  D --> E{"Rows == nights?"}
  E -->|"No"| F["Roll back, 409"]
  E -->|"Yes"| G["Save PENDING 15 min, 201"]
```

### Package structure
**Package by feature** (`hotel`, `inventory`, `booking`), layered inside. A booking change only touches the `booking` folder.

- Controller → service → repository, no reverse or skipping.
- Entities never leave the service; controllers return DTOs.
- Lock the rules in with ArchUnit architecture tests.
- "Today" uses the hotel's time zone via an injected `Clock`.

### What to test
Many unit tests at the base, few E2E at the top. The most valuable is a **concurrency test** on real MySQL via Testcontainers.

| Kind | Example |
| --- | --- |
| Unit | Multi-night pricing, coupons |
| `@WebMvcTest` | Missing `Idempotency-Key` → 400 |
| Concurrency | 20 threads race for 1 room → exactly 1 wins |

### Remember
- Nights are half-open `[checkin, checkout)`, consistently everywhere.
- The expiry job also uses a conditional update.
- Money is `BigDecimal`, compared with `compareTo`.
- Lists use DTO projections to avoid N+1.
### Interview points
- Two people book the last room? → Conditional UPDATE, affected rows equal nights.
- Why real MySQL, not H2? → H2 differs in syntax, CHECK, locking.
- Expiry job on 3 instances? → `WHERE status = 'PENDING'` or ShedLock.
### Common mistakes
- Trusting the `findBy...` at the top to block duplicate keys.
- Using `@FutureOrPresent`, so "today" follows the JVM time zone.
- Calling `this.create(...)` inside the class, bypassing the transaction.
::::

The first version of the booking method reads naturally: look up the free rooms, and if there are enough, subtract and save the booking. The single-threaded test is green. You add a test with 20 threads booking the last room, and 3 bookings succeed.

Adding `@Transactional` changes nothing, because the method already had it. A transaction makes everything save together or not at all. It doesn't stop two people from both reading "1 left".

## Check and subtract in one statement

The gap is between the read and the write. If the database checks and subtracts in a single statement, there is no gap:

```java
public interface RoomInventoryRepository extends JpaRepository<RoomInventory, RoomInventoryId> {
    @Modifying
    @Query(value = """
        UPDATE room_inventory SET booked_rooms = booked_rooms + :qty
        WHERE room_type_id = :roomTypeId AND stay_date >= :checkin AND stay_date < :checkout
          AND total_rooms - booked_rooms >= :qty""", nativeQuery = true)
    int reserve(long roomTypeId, LocalDate checkin, LocalDate checkout, int qty);
}
```

The `room_inventory` table from [part 1](https://steelreed.com/en/posts/pet-project-thuc-hanh/) has one row per night. A guest staying three nights needs this statement to change three rows. The second person waits for the first one's row locks, and when their turn comes MySQL checks the condition against the latest numbers, finds no room left, and changes nothing.

Fewer rows than nights means some night was full. Throw a `RuntimeException`, and the nights that were just taken are given back too. Notice `stay_date < :checkout`: a guest who checks out on the 5th doesn't occupy the night of the 5th. Write `<=` by mistake and every booking is off by one night.

Locking first with `SELECT … FOR UPDATE` is also correct, and you need it when the check takes several steps in Java. I keep it as the second choice because the locks are held longer. Optimistic locking with a `version` column suits places with little contention. For a holiday room that everybody is clicking on, most of them would have to try again.

## The app sends it again, and the guest has two bookings

A guest books on a phone, the network drops, and the app never gets the answer, so it sends the request again. The server sees two valid requests. To tell them apart, the app has to send a code generated when the guest pressed the button, in the `Idempotency-Key` header, and reuse the same code when it resends. The database keeps a unique key on the pair of user and code.

```java
@Transactional
public BookingResponse create(long userId, String idemKey, CreateBookingRequest req) {
    int nights = (int) ChronoUnit.DAYS.between(req.checkin(), req.checkout());
    int updated = inventory.reserve(req.roomTypeId(), req.checkin(), req.checkout(), req.quantity());
    if (updated != nights) throw new RoomUnavailableException(req.roomTypeId());  // rolls back every night
    PriceBreakdown price = pricing.calculate(inventory.pricesFor(req), req.quantity());
    Booking booking = Booking.pending(userId, req, nights, price, idemKey,
            Instant.now(clock).plus(Duration.ofMinutes(15)));
    return BookingResponse.from(bookings.saveAndFlush(booking));  // UNIQUE (user_id, idempotency_key)
}
```

The second attempt violates `UNIQUE`, the whole transaction is dropped, and the rooms it took are given back. Catch that error outside `create`, read the existing booking, and return it to the app. Catching it inside doesn't work, because that transaction is already broken. The caller has to live in a different bean, otherwise `@Transactional` [doesn't run](https://steelreed.com/en/posts/phong-van-bi-hoi-transactional-khong-chay/). Exercise 1 has one more trap in this very spot.

A new booking is pending and holds the room for 15 minutes. A job clears the expired ones, again with a conditional statement, `WHERE status = 'PENDING'`, so that it doesn't cancel a guest who has just paid.

## What the API tells the caller

Searching is `GET /api/v1/hotels` with the filters in the URL, so you can copy the link to a friend. Booking is `POST /api/v1/bookings`, which returns 201 with the address of the new booking, or 409 when the rooms are gone. Keeping 409 apart from 400 is worth it: 400 says "you sent something wrong", 409 says "you sent it right but too late", and the app shows a different screen for each.

"Today" is another place where things drift. The server runs on UTC, the hotel is in Hanoi, and at 6 in the morning the server still thinks it is yesterday. Pass in a `Clock` and calculate in the hotel's time zone.

## Twenty threads on a real MySQL

This is the test most worth writing in this project: exactly 1 room left, and 20 threads waiting on one `CountDownLatch` before they all go. Expect 1 successful booking, 19 `RoomUnavailableException`s, and `booked_rooms` equal to `total_rooms`. Run it against the old version first and watch it fail, otherwise you don't know whether it can catch the bug.

Use Testcontainers to run a real MySQL. H2 locks rows differently, so green on H2 tells you nothing. Being able to describe this test in an interview, with the 3 bookings you saw before the fix, is far more convincing than "I handled concurrency".

## What to build first

The code is split by feature: `hotel`, `inventory`, `booking`, each folder with its own controller, service and repository. To change how booking works, you open one folder. Build it in steps that each run on their own: a skeleton with CI, search, booking together with its multi-threaded test, and only then a load test to see whether you meet 300 ms at 50 requests per second.

## Exercises

### Exercise 1: Booked, but the app says sold out

The AI wrote the wrapper around `create` like this. A guest gets the very last room, the network drops, the app resends with the same code, and gets a 409 for no rooms left. Why, and how do you fix it?

```java
public BookingResponse book(long userId, String idemKey, CreateBookingRequest req) {
    try {
        return bookingService.create(userId, idemKey, req);
    } catch (DataIntegrityViolationException e) {
        return bookings.findByUserIdAndIdempotencyKey(userId, idemKey)
                .map(BookingResponse::from).orElseThrow(() -> e);
    }
}
```

::::deep[Solution to Exercise 1]
The resend runs `reserve` first. The last room was taken by this same guest, so `reserve` changes 0 rows and throws `RoomUnavailableException`. The code never gets as far as inserting the booking, so `UNIQUE` has no chance to speak up.

Look for the booking by its code before booking, and look again when either error occurs:

```java
public BookingResponse book(long userId, String idemKey, CreateBookingRequest req) {
    var existing = bookings.findByUserIdAndIdempotencyKey(userId, idemKey);
    if (existing.isPresent()) return BookingResponse.from(existing.get());
    try {
        return bookingService.create(userId, idemKey, req);
    } catch (DataIntegrityViolationException | RoomUnavailableException e) {
        return bookings.findByUserIdAndIdempotencyKey(userId, idemKey)
                .map(BookingResponse::from).orElseThrow(() -> e);
    }
}
```

The first lookup covers a resend that arrives later. The lookup inside `catch` covers two requests that arrive together, when neither has seen a booking yet. Test: 1 room left, send the same code twice, once in sequence and once in parallel, and both times you must get the same booking back.
::::

### Exercise 2: Add cancellations

Product wants "free cancellation when check-in is more than 24 hours away". Write the scenarios, then point out what has to change.

::::deep[Solution to Exercise 2]
```gherkin
Scenario: Free cancellation
  Given a CONFIRMED booking with check-in in 3 days
  When the owner calls POST /api/v1/bookings/1001/cancel
  Then the status is CANCELLED and each night's rooms are returned
Scenario: Too late
  Given check-in in 10 hours
  When they cancel
  Then 422 "cancellation window closed"
Scenario: Cancelling twice
  Given the booking is already CANCELLED
  When they cancel again
  Then 200 with the same status, and rooms aren't returned again
```

A booking needs a new path from pending or confirmed to cancelled. Giving rooms back needs a condition: change the status with `WHERE status IN ('PENDING','CONFIRMED')`, and only add the rooms back if that changed 1 row. Otherwise cancelling twice creates a room that doesn't exist.

"24 hours before check-in" is in the hotel's local time, so the hotel table needs a time zone column. One line of requirements ends up changing the schema, and writing the scenarios first is how you see that early.
::::

## Useful phrases for interviews

- "Check-then-act is a race condition, so I'd use a conditional update and check the affected row count."
- "I keep entities inside the service layer and only expose DTOs at the API boundary."
- "I'd rather enforce the layering with an ArchUnit test than rely on reviewers to catch it."
- "For this kind of test I use Testcontainers, because H2 behaves differently from MySQL under concurrency."
- "That requirement looks small, but it actually forces a schema change, so it's better to catch it at the spec stage."
- "Search is a safe, idempotent read, so it's a GET with query parameters and it can be cached."
- "The expiry job is safe to run twice, because the status transition itself is a conditional update."
- "If two requests arrive with the same idempotency key, the unique constraint lets exactly one through and the other gets the existing booking."
