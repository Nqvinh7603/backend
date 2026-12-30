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
### The search API and the booking API
Search is a `GET` with its filters in the URL, so the link can be shared. Booking is `POST /bookings` with an `Idempotency-Key` header.

| API | Success | Main errors |
| --- | --- | --- |
| `GET /api/v1/hotels?city=&sleeps=…` | 200 | 400 |
| `GET /api/v1/hotels/{hotelId}` | 200 | 404 |
| `POST /api/v1/bookings` | 201 + `Location` | 409 sold out |

### Preventing overbooking with a conditional UPDATE
If you read the room count and then write, two requests can both see a free room. One **conditional UPDATE** checks and subtracts together, which avoids that.

```sql
UPDATE room_inventory
SET    booked_rooms = booked_rooms + :qty
WHERE  room_type_id = :roomTypeId
  AND  stay_date >= :checkin
  AND  stay_date <  :checkout
  AND  total_rooms - booked_rooms >= :qty;
-- rows == nights, otherwise roll back
```

### The booking flow with an Idempotency-Key
Taking rooms and saving the booking share one `@Transactional`, so an error gives the nights back. The key `UNIQUE (user_id, idempotency_key)` stops duplicate bookings.

```mermaid
flowchart TD
  A["POST /bookings + Idempotency-Key"] --> B{"Booking for this key?"}
  B -->|"Yes"| C["Return existing booking"]
  B -->|"No"| D["Conditional UPDATE"]
  D --> E{"Rows == nights?"}
  E -->|"No"| F["Roll back, 409"]
  E -->|"Yes"| G["Save PENDING 15 min, 201"]
```

### Packages split by feature
`hotel`, `inventory` and `booking` each have their own controller, service and repository. A booking change only opens `booking`.

- Controllers call services, services call repositories, no shortcuts.
- Entities never leave the service; controllers return DTOs.
- ArchUnit tests check these rules automatically.
- "Today" follows the hotel's time zone, using an injected `Clock`.

### Unit tests, @WebMvcTest and concurrency tests
Write many unit tests and few E2E tests. The most valuable one is a **concurrency test** on real MySQL, run with **Testcontainers**.

| Kind | Example |
| --- | --- |
| Unit | Multi-night pricing, coupons |
| `@WebMvcTest` | Missing `Idempotency-Key` → 400 |
| Concurrency | 20 threads book 1 room → exactly 1 succeeds |

### Remember
- Count nights as `[checkin, checkout)`, without the checkout day.
- The expiry job also uses a conditional UPDATE.
- Money is `BigDecimal`, compared with `compareTo`.
- List APIs read straight into DTOs to avoid N+1.
### Interview points
- What if two people book the last room? → The conditional UPDATE lets only one of them take it.
- Why test on real MySQL, not H2? → H2 locks rows differently.
- Is the expiry job safe on 3 instances? → Yes, thanks to `WHERE status = 'PENDING'`.
### Common mistakes
- Relying only on `findBy...` to block duplicate keys, without `UNIQUE`.
- Using `@FutureOrPresent`, so "today" follows the JVM time zone.
- Calling `this.create(...)` inside the class, so there is no transaction.
::::

The first version of the booking method looks up the free rooms, and if there are enough, subtracts and saves the booking. The single-threaded test is green, but with 20 threads booking the last room, 3 bookings succeed. The method already has `@Transactional`, but a transaction doesn't stop two people from both reading "1 left".

## Prevent overbooking with a conditional UPDATE

**Let the database check and subtract in a single `UPDATE`, so no thread can read the old room count in between.**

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

The `room_inventory` table from [part 1](https://steelreed.com/en/posts/pet-project-thuc-hanh/) has one row per night, so a three-night stay needs this statement to change three rows.

- The second person waits for the first one's row locks. Then MySQL checks the condition against the latest numbers, finds no room left, and changes nothing.
- Fewer rows than nights means some night was full. Throw a `RuntimeException` so the nights just taken are given back.
- It is `stay_date < :checkout` because a guest who checks out on the 5th doesn't occupy that night. With `<=`, every booking is off by one night.

| Alternative | When to use it | Trade-off |
| --- | --- | --- |
| `SELECT … FOR UPDATE` | The check takes several steps in Java | Locks are held longer |
| Optimistic locking, `version` column | Little contention | For a holiday room, most people have to try again |

## Use an Idempotency-Key to prevent duplicate bookings

**The app sends a code generated at the button press and reuses it on a resend. A unique key on user and code blocks the duplicate.**

When the network drops, the app resends. Without this code, the server sees two valid requests and creates two bookings. The code goes in the `Idempotency-Key` header.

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

1. The second attempt violates `UNIQUE`, the whole transaction is dropped, and the rooms it took are given back.
2. Catch that error outside `create`, because the transaction inside is already broken. Read the existing booking and return it to the app.
3. Keep the caller in a different bean, otherwise `@Transactional` [doesn't run](https://steelreed.com/en/posts/phong-van-bi-hoi-transactional-khong-chay/).

There is one more bug in this part, and you will look for it in Exercise 1.

A new booking holds the room for 15 minutes. The job that clears expired ones also uses a condition, `WHERE status = 'PENDING'`, so it doesn't cancel a guest who has just paid.

## Booking API design, the 409 status and time zones

**Return 409 when the request is fine but the rooms are gone, and 400 when the request is wrong, so the app can show different messages.**

- Search: `GET /api/v1/hotels`, with filters in the URL so a guest can copy the link and send it to someone.
- Booking: `POST /api/v1/bookings`, which returns 201 with the address of the new booking.
- "Today" follows the hotel's time zone, using an injected `Clock`. At 6 in the morning in Hanoi, a server on UTC still thinks it is yesterday.

## Test 20 concurrent threads with Testcontainers and MySQL

**Run the multi-threaded test on real MySQL, and run it against the old code first to be sure it catches the bug.**

1. Leave exactly 1 room, with 20 threads waiting on one `CountDownLatch` before they all go.
2. Expect 1 successful booking, 19 `RoomUnavailableException`s, and `booked_rooms` equal to `total_rooms`.

Testcontainers runs a real MySQL. H2 locks rows differently, so a green test on H2 doesn't prove the code is correct on MySQL. In an interview, describe this test with the 3 bookings you saw before the fix.

## Packages by feature and the build order

**Split the code by feature, `hotel`, `inventory`, `booking`, so changing how booking works opens only one folder.**

Each folder has its own controller, service and repository. Build in steps that each run on their own:

1. A skeleton with CI.
2. Search.
3. Booking together with its multi-threaded test.
4. A load test to see whether you meet 300 ms at 50 requests per second.

## Exercises

### Exercise 1: A resend with the same Idempotency-Key gets 409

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
The resend runs `reserve` first. The last room was taken by this same guest, so `reserve` changes 0 rows and throws `RoomUnavailableException`. The code never gets as far as inserting the booking, so the `UNIQUE` key is never checked.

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

### Exercise 2: Add a booking cancellation API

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

A booking needs a new status change, from pending or confirmed to cancelled. Giving rooms back needs a condition: change the status with `WHERE status IN ('PENDING','CONFIRMED')`, and only add the rooms back if that changed 1 row. Otherwise cancelling twice creates a room that doesn't exist.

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
