---
title: "The hotel booking example: APIs, preventing overbooking and the Spring Boot plan"
description: "The API list, preventing overbooking with a conditional update, idempotency keys, package layout, controller, service, the search query, milestones and a testing strategy with Testcontainers."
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
```mermaid
flowchart LR
  R["POST /bookings<br/>+ Idempotency-Key"] --> U["UPDATE room_inventory<br/>WHERE total - booked >= qty"]
  U -->|"rows = nights"| OK["201 + Location"]
  U -->|"missing nights"| RB["rollback, 409"]
  R -.->|"resent"| UQ["UNIQUE (user_id, key):<br/>return the old booking"]
```

- Search: `GET` + query params; booking: `POST /bookings` + `Idempotency-Key` → 201 + `Location`, sold out 409.
- Prevent overbooking with **one conditional UPDATE** `total - booked >= qty`; if rows ≠ nights, roll back.
- The real idempotency guard is `UNIQUE (user_id, idempotency_key)`, not a `findBy...` at the top of the method.
- Package by feature, layered inside as controller → service → repository; enforced with ArchUnit.
- Test on real MySQL (Testcontainers): 20 threads racing for 1 room → exactly 1 succeeds.

**Read on if:** your pet project takes bookings and has no concurrency test yet.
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

## 1. The problem

The first `create` reads available rooms and, if there are enough, decrements and saves a booking. The single-threaded test is green. 20 threads booking the last room: 3 bookings succeed. The mobile app resends on a flaky network: a fourth booking.

## 2. Key idea

Like a ticket counter: only tear the ticket if the seat is free **at the moment of tearing**, not when the customer asked "any seats left?". Reading and then writing (**check-then-act**) leaves a gap for another request to slip in.

Merge "check" and "decrement" into **one conditional UPDATE** across every night. An InnoDB `UPDATE` reads the latest version and holds the write lock until commit, so the second request waits, then updates nothing. It succeeds **if and only if the affected row count equals the number of nights**; otherwise throw a `RuntimeException` to roll back the nights already decremented.

| Preventing overbooking | Use when | Don't use when |
| --- | --- | --- |
| **Conditional update** | the default: one SQL statement, no prior read | the condition is too complex to express in SQL |
| `SELECT ... FOR UPDATE` | multi-step checks in Java | locking many rows in inconsistent order: deadlocks |
| Optimistic locking (`version`) | low contention | hot rooms, holidays: endless retries |
| Holds in Redis with a TTL | very high load (flash sales) | a pet project: another system, two sources of truth |

### 2.1 API and code structure

- **Search** is `GET /api/v1/hotels?city=&sleeps=&checkin=&checkout=`: read-only, cacheable, shareable. Errors use **Problem Details** (RFC 9457).
- **Booking** is `POST /api/v1/bookings` with an `Idempotency-Key` header: 201 + `Location`, sold out 409, invalid coupon 422.
- **Package by feature** (`hotel`, `inventory`, `booking`), with `api → application → infra` inside: no backwards or skipping calls; entities don't leave the service. Enforce it with **ArchUnit**.
- **Nights** are the half-open range `[checkin, checkout)`, consistent across inventory, night count and price. "Today" is in the hotel's time zone: inject a `Clock`, don't use `@FutureOrPresent` on a JVM running UTC.

## 3. In Java

```java
public interface RoomInventoryRepository extends JpaRepository<RoomInventory, RoomInventoryId> {
    @Modifying
    @Query(value = """
        UPDATE room_inventory SET booked_rooms = booked_rooms + :qty
        WHERE room_type_id = :roomTypeId AND stay_date >= :checkin AND stay_date < :checkout
          AND total_rooms - booked_rooms >= :qty""", nativeQuery = true)
    int reserve(long roomTypeId, LocalDate checkin, LocalDate checkout, int qty);
}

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

Two requests with the same key arriving together both miss the old booking via `findBy...`; the second violates `UNIQUE`, so catch `DataIntegrityViolationException` **outside** `create` (its transaction is already rollback-only, which also returns the nights it took) and read the existing booking in a new transaction. Money is `BigDecimal`, compared with `compareTo` (`2.0` doesn't `equals` `2.00`).

::::deep[Testing strategy]
- **Unit**: `PricingService` (nightly prices, fees, coupons, rounding), booking status rules.
- **Integration on real MySQL** (Testcontainers): H2 doesn't match MySQL's locking or `CHECK`. The key test: 1 room left, 20 threads booking at once via a `CountDownLatch`, expecting exactly 1 success, 19 `RoomUnavailableException`s, and `booked_rooms` = `total_rooms`.
- **Idempotency**: two parallel requests with the same key, expecting one booking.
- **API**: MockMvc checks 201 + `Location`, 409 as `application/problem+json`, 400 when `checkout <= checkin`.
- **Architecture**: ArchUnit tests that controllers don't call repositories and `domain` doesn't depend on `api`.
- Milestones M0 (skeleton, CI) to M6 (load test p95 < 300 ms at 50 req/s): each has a measurable definition of done.
::::

## 4. Working with AI

**Delegate to AI:** controllers, DTOs with Bean Validation, mappers, MockMvc tests, Testcontainers setup.

**Check yourself:**

- [ ] No check-then-act on inventory; the changed row count is compared with the night count.
- [ ] There's `UNIQUE (user_id, idempotency_key)` and `DataIntegrityViolationException` is handled.
- [ ] Business exceptions are unchecked; `create` is called through the proxy.
- [ ] Concurrency tests run on real MySQL, not H2.
- [ ] "Today" comes from a `Clock` in the hotel's time zone.

## 5. Exercises

### Exercise 1: Review a `create` that "prevents overbooking"

AI wrote `if (inventoryRepo.available(roomTypeId, checkin, checkout) >= qty) { inventoryRepo.decrement(...); bookings.save(...); }` inside `@Transactional`, with a green single-threaded test. Find the bug, name a test that proves it, fix it.

::::deep[Solution to Exercise 1]
- Check-then-act: two requests both read "1 left" and both decrement. `@Transactional` at the default isolation doesn't stop it (plain reads are snapshots).
- Test: Testcontainers MySQL, 1 room left, 20 threads via a `CountDownLatch`; count bookings: more than 1.
- Fix: one `UPDATE ... WHERE total_rooms - booked_rooms >= :qty` across every night, compare rows with nights, throw a `RuntimeException` if short. Keep `CHECK (booked_rooms BETWEEN 0 AND total_rooms)` as the final net.
::::

### Exercise 2: Extend the requirements: cancellations

Product wants "free cancellation up to 24 hours before check-in". Write the BDD and list what has to change.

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

What changes: a `CONFIRMED/PENDING → CANCELLED` transition; the room-return update is conditional on `WHERE status IN ('PENDING','CONFIRMED')` so it happens once; "24 hours before check-in" is in the hotel's time zone, so hotels need a `time_zone` column. A small requirement forces a schema change: catch that at the spec stage.
::::

## Summary

- Check-then-act causes overbooking; one conditional UPDATE doesn't.
- Compare changed rows with nights; a `RuntimeException` rolls back the decremented nights.
- The idempotency guard is `UNIQUE`, not `findBy`.
- Package by feature, three layers, enforced with ArchUnit.
- Test on real MySQL: 20 threads for 1 room, exactly 1 wins.

Next: [Part 3: Interview review](/en/posts/pet-project-thuc-hanh-phan-2).

## Useful phrases for interviews

- "Check-then-act is a race condition, so I'd use a conditional update and check the affected row count."
- "I keep entities inside the service layer and only expose DTOs at the API boundary."
- "I'd rather enforce the layering with an ArchUnit test than rely on reviewers to catch it."
- "For this kind of test I use Testcontainers, because H2 behaves differently from MySQL under concurrency."
- "That requirement looks small, but it actually forces a schema change, so it's better to catch it at the spec stage."
- "Search is a safe, idempotent read, so it's a GET with query parameters and it can be cached."
- "The expiry job is safe to run twice, because the status transition itself is a conditional update."
- "If two requests arrive with the same idempotency key, the unique constraint lets exactly one through and the other gets the existing booking."
