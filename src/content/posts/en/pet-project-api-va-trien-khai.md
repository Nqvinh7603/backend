---
title: "The hotel booking example: APIs, preventing overbooking and the Spring Boot plan"
description: "The API list, preventing overbooking with a conditional update, idempotency keys, package layout, controller, service, the search query, milestones and a testing strategy with Testcontainers."
date: 2026-11-17
area: system-design
level: mid
kind: practice
series: backend-fundamentals
tags: [overbooking, idempotency-key, conditional-update, testcontainers, archunit, n-plus-1]
coverIcon: "springboot"
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · **2. APIs and overbooking** · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

This post covers the APIs, **preventing overbooking** when many people book at once, the Spring Boot plan, and tests that prove it. Read sections 2.2–2.4 of [part 1](/en/posts/pet-project-thuc-hanh) first (`room_inventory`, booking statuses, the DDL). The hotel system is **a worked example**; the main pet project, E-Learning ([Designing REST APIs — Exercise 2](/en/posts/thiet-ke-rest-api-spring-boot), [the E-Learning schema](/en/posts/bai-tap-sql-e-learning)), reuses these techniques unchanged.

:::summary
- Search: `GET` + query parameters; booking: `POST /bookings` + `Idempotency-Key` → 201 + `Location`, 409 when sold out.
- Prevent overbooking with **one conditional UPDATE** `total - booked >= qty`; rows ≠ nights means roll back.
- The real idempotency guard is `UNIQUE (user_id, idempotency_key)`, not the `findBy...` call up top.
- Package by feature, layered inside: controller → service → repository; enforced with ArchUnit.
- Test on real MySQL (Testcontainers): 20 threads racing for 1 room → exactly 1 wins.

**Picture it:** a ticket booth tears off a ticket only if the seat is free **at the moment of tearing**, not when the customer asked "any seats left?".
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

## 1. API list

**Key idea:** nine endpoints under `/api/v1`, JSON, ISO `yyyy-MM-dd` dates, errors as **Problem Details (RFC 9457)** ([REST conventions](/en/posts/thiet-ke-rest-api-spring-boot)).

| Group | Main endpoints |
| --- | --- |
| Hotels | `GET /hotels` (search), `GET /hotels/{hotelId}`, `.../room-types`, `.../reviews` |
| Bookings | `POST /bookings` (201), `GET /bookings/{bookingId}`, `.../confirm`, `.../review` |
| Users | `GET /users/me/bookings` |

:::tradeoff[Search with GET and query parameters or POST /search]{level=junior}
`GET`, not `POST /hotels/search`: search is **read-only, safe, idempotent**, so it can be cached (CDN, browser) and shared. Filters go in the query string (`?city=hanoi` → `&sleeps=2` → `&checkin=...&checkout=...`); `hotelId` identifies a resource, so it goes in the path.
:::

::::deep[Full API table, sample request and responses]
| # | Method | Path | Purpose | Success | Main errors |
| --- | --- | --- | --- | --- | --- |
| 1 | GET | `/api/v1/hotels?city=&sleeps=&checkin=&checkout=&rooms=&page=&size=&sort=` | Search hotels with availability | 200 | 400 |
| 2 | GET | `/api/v1/hotels/{hotelId}` | Hotel details + room types | 200 | 404 |
| 3 | GET | `/api/v1/hotels/{hotelId}/room-types?checkin=&checkout=` | Available room types + nightly prices | 200 | 400, 404 |
| 4 | POST | `/api/v1/bookings` (header `Idempotency-Key`) | Create a booking | 201 | 400, 409, 422 |
| 5 | GET | `/api/v1/bookings/{bookingId}` | View my booking | 200 | 403, 404 |
| 6 | GET | `/api/v1/users/me/bookings` | Booking history | 200 | 401 |
| 7 | POST | `/api/v1/bookings/{bookingId}/confirm` | Confirm (after payment) | 200 | 409 |
| 8 | GET | `/api/v1/hotels/{hotelId}/reviews` | List reviews | 200 | 404 |
| 9 | POST | `/api/v1/bookings/{bookingId}/review` | Review a stay | 201 | 409 |

Lists are paginated. Problem Details is a standard JSON body with `type`, `title`, `status` and `detail`. Besides caching, `GET` can also be bookmarked.

```http
POST /api/v1/bookings
Content-Type: application/json
Authorization: Bearer <token>
Idempotency-Key: 6f1c2e0a-9b7d-4c1e-8f3a-2d5b7c9e1a40

{
  "hotelId": 42,
  "roomTypeId": 7,
  "checkin": "2026-12-01",
  "checkout": "2026-12-03",
  "quantity": 2,
  "couponCodes": ["WINTER10"],
  "paymentMethod": "PAY_AT_HOTEL",
  "contact": { "name": "Nguyen Van A", "phone": "+84901234567", "email": "a@example.com" }
}
```

```http
HTTP/1.1 201 Created
Location: /api/v1/bookings/1001

{
  "id": 1001,
  "status": "PENDING",
  "nights": 2,
  "quantity": 2,
  "originalPrice": 4000000.00,
  "fee": 200000.00,
  "discountTotal": 400000.00,
  "finalPrice": 3800000.00,
  "expiresAt": "2026-11-17T10:15:00Z"
}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json

{
  "type": "https://api.example.com/problems/room-unavailable",
  "title": "Room unavailable",
  "status": 409,
  "detail": "Room type 7 has fewer than 2 rooms left on 2026-12-02"
}
```
::::

## 2. The hardest part: preventing overbooking

**Key idea:** merge "check a room is free" and "take the room" into **one conditional UPDATE**; it succeeds if and only if the affected row count equals the number of nights.

:::pitfall[Check-then-act on inventory causes overbooking]{level=mid}
```java
// WRONG under concurrency: check-then-act
int available = inventoryRepo.available(roomTypeId, date);
if (available >= qty) {
    inventoryRepo.setBooked(roomTypeId, date, booked + qty);   // two threads both pass the if
}
```

Two requests both see "1 room left", and both write.
:::

```sql
UPDATE room_inventory
SET    booked_rooms = booked_rooms + :qty
WHERE  room_type_id = :roomTypeId
  AND  stay_date >= :checkin AND stay_date < :checkout
  AND  total_rooms - booked_rooms >= :qty;
-- Success if and only if the affected row count == number of nights
```

It's safe because an InnoDB `UPDATE` reads the latest committed row and holds a write lock until the transaction ends: the second request waits, re-evaluates the condition, and updates nothing.

:::tradeoff[Preventing overbooking: conditional update, pessimistic lock, optimistic lock or Redis]{level=senior}
| Approach | Pros | Cons |
| --- | --- | --- |
| **Conditional update** | One SQL statement, no read first, very fast | The condition lives in SQL |
| Pessimistic lock `SELECT ... FOR UPDATE` | Easy to follow; complex checks in Java | Holds locks longer, deadlock risk |
| Optimistic lock (`version` column) | No locks held | Hot rooms → endless retries |
| Holds in Redis (TTL) | Handles huge load | Another system, two sources to sync |

For a pet project (and plenty of real systems), the **conditional update** is the best choice.
:::

The full flow (idempotency key, coupons):

```mermaid
sequenceDiagram
  participant C as Client
  participant API as BookingController
  participant S as BookingService
  participant DB as MySQL
  C->>API: POST /bookings (Idempotency-Key)
  API->>S: create(command)
  S->>DB: SELECT booking WHERE user_id AND idempotency_key
  alt already exists
    S-->>API: return the existing booking
  else new
    S->>DB: BEGIN
    S->>DB: UPDATE room_inventory ... AND total - booked >= qty
    alt rows != nights
      S->>DB: ROLLBACK
      S-->>API: RoomUnavailableException (409)
    else enough rooms
      S->>DB: SELECT nightly prices, compute total, claim coupon (UPDATE coupon SET remaining = remaining - 1 WHERE remaining > 0)
      S->>DB: INSERT booking (PENDING, expires_at = now + 15 min)
      S->>DB: COMMIT
      S-->>API: Booking
    end
  end
  API-->>C: 201 Created
```

A [scheduled job](/en/posts/cron-job) releases rooms every minute for `PENDING` bookings with `expires_at < now()` (move to `EXPIRED`, give `booked_rooms` back), also via a conditional update `WHERE status = 'PENDING'` so several instances can't release twice.

::::deep[The overbooking approaches in detail]
- Overbooking (selling more rooms than exist) happens when two requests interleave between the read and the write; the naive approach reads the free rooms and, if there are enough, writes the booking and decrements the rooms.
- Conditional (atomic) update: `UPDATE ... SET booked = booked + q WHERE ... AND total - booked >= q`, then check the affected row count.
- Pessimistic locking: `SELECT ... FOR UPDATE`, then update; deadlocks happen if lock order differs.
- Optimistic locking: update `WHERE version = ?`, retry on failure; high contention means hot rooms, holidays.
- Redis: place a TTL "hold" first, write to the DB later.
- The idempotency key is a key the client sends so the server can recognise a resent request.
::::

## 3. Spring Boot implementation plan

**Key idea:** package by feature with three layers inside; seven milestones M0–M6, each with a measurable definition of done.

### 3.1 Package layout: by feature, layered inside

Package by feature: a booking change only touches the `booking` folder.

```text
com.example.booking
├── hotel
│   ├── api          HotelController, HotelSearchRequest, HotelSummaryResponse
│   ├── application  HotelQueryService
│   ├── domain       Hotel, Location, RoomType
│   └── infra        HotelRepository, HotelSearchRepository (native query)
├── inventory
│   ├── domain       RoomInventory, RoomInventoryId
│   └── infra        RoomInventoryRepository
├── booking
│   ├── api          BookingController, CreateBookingRequest, BookingResponse
│   ├── application  BookingService, PricingService, BookingExpiryJob
│   ├── domain       Booking, BookingStatus, money rules
│   └── infra        BookingRepository
├── coupon ...
├── review ...
└── common           GlobalExceptionHandler, ProblemDetail mapping, auditing config
```

```mermaid
flowchart TB
  C[Controller<br/>HTTP, DTO validation, status codes] --> S[Service<br/>use cases, transactions, business rules]
  S --> R[Repository<br/>Spring Data JPA, native queries]
  R --> DB[(MySQL)]
```

The rule: controller → service → repository, **never backwards, never skipping a layer**; JPA entities never leave the service, controllers use DTOs; enforce it with **ArchUnit** instead of relying on code review.

```java
@AnalyzeClasses(packages = "com.example.booking")
class ArchitectureTest {
    @ArchTest
    static final ArchRule layers = layeredArchitecture().consideringAllDependencies()
            .layer("Api").definedBy("..api..")
            .layer("Application").definedBy("..application..")
            .layer("Infra").definedBy("..infra..")
            .whereLayer("Api").mayNotBeAccessedByAnyLayer()
            .whereLayer("Application").mayOnlyBeAccessedByLayers("Api")
            .whereLayer("Infra").mayOnlyBeAccessedByLayers("Application");
}
```

### 3.2 Controller and DTOs

The DTO is a `record` with Bean Validation; the controller reads `Idempotency-Key`, calls the service and returns `201` with `Location`.

::::deep[Code for CreateBookingRequest and BookingController]
A DTO is an object that only carries data across the API; ArchUnit is a library that checks package dependencies while the tests run (section 3.1). Controllers accept and return DTOs.

```java
public record CreateBookingRequest(
        @NotNull Long hotelId,
        @NotNull Long roomTypeId,
        @NotNull @FutureOrPresent LocalDate checkin,
        @NotNull LocalDate checkout,
        @Min(1) @Max(10) int quantity,
        List<@NotBlank String> couponCodes,
        @NotNull PaymentMethod paymentMethod,
        @NotNull @Valid Contact contact) {

    public record Contact(@NotBlank String name,
                          @NotBlank @Pattern(regexp = "^\\+?[0-9]{8,15}$") String phone,
                          @NotBlank @Email String email) {}

    @AssertTrue(message = "checkout must be after checkin and stay at most 30 nights")
    boolean isValidStay() {
        if (checkin == null || checkout == null) return true;   // let @NotNull report it
        long nights = ChronoUnit.DAYS.between(checkin, checkout);
        return nights >= 1 && nights <= 30;
    }
}

@RestController
@RequestMapping("/api/v1/bookings")
@RequiredArgsConstructor
class BookingController {
    private final BookingService bookingService;

    @PostMapping
    ResponseEntity<BookingResponse> create(@RequestHeader("Idempotency-Key") @Size(max = 64) String idemKey,
                                           @AuthenticationPrincipal AppUser user,
                                           @Valid @RequestBody CreateBookingRequest req) {
        BookingResponse body = bookingService.create(user.id(), idemKey, req);
        return ResponseEntity.created(URI.create("/api/v1/bookings/" + body.id())).body(body);
    }
}
```
::::

:::pitfall[Which time zone is "today" in]{level=mid}
`@FutureOrPresent` and `LocalDate.now()` use the JVM's time zone: with the server on UTC, a guest in Vietnam can book a night already passed between 00:00 and 07:00, and a guest further west gets a valid booking rejected.

Fix: store a `ZoneId` per hotel and check in the service with `LocalDate.now(clock.withZone(hotel.zone()))` (injected `Clock`) instead of `@FutureOrPresent`. [Case study with real outputs](/en/posts/datetime-timezone-cho-backend).
:::

Count nights half-open `[checkin, checkout)`, consistently across the inventory query, the nights calculation and the price.

### 3.3 Service: transactions and business rules

`create` runs in one `@Transactional`: look up the key, `reserve`, compare rows with nights, price it, save a `PENDING` booking expiring in 15 minutes.

```java
public interface RoomInventoryRepository extends JpaRepository<RoomInventory, RoomInventoryId> {

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
           update RoomInventory i
              set i.bookedRooms = i.bookedRooms + :qty
            where i.id.roomTypeId = :roomTypeId
              and i.id.stayDate >= :checkin and i.id.stayDate < :checkout
              and i.totalRooms - i.bookedRooms >= :qty
           """)
    int reserve(long roomTypeId, LocalDate checkin, LocalDate checkout, int qty);
}
```

::::deep[Code for BookingService.create]
```java
@Service
@RequiredArgsConstructor
public class BookingService {
    private final BookingRepository bookings;
    private final RoomInventoryRepository inventory;
    private final PricingService pricing;
    private final CouponService coupons;
    private final Clock clock;   // inject a Clock so time is testable

    @Transactional
    public BookingResponse create(long userId, String idemKey, CreateBookingRequest req) {
        Optional<Booking> existing = bookings.findByUserIdAndIdempotencyKey(userId, idemKey);
        if (existing.isPresent()) {
            return BookingResponse.from(existing.get());
        }

        int nights = (int) ChronoUnit.DAYS.between(req.checkin(), req.checkout());
        int updated = inventory.reserve(req.roomTypeId(), req.checkin(), req.checkout(), req.quantity());
        if (updated != nights) {
            // a RuntimeException -> @Transactional rolls everything back, including nights already decremented
            throw new RoomUnavailableException(req.roomTypeId(), req.checkin(), req.checkout());
        }

        List<BigDecimal> nightly = inventory.pricesFor(req.roomTypeId(), req.checkin(), req.checkout());
        PriceBreakdown price = pricing.calculate(nightly, req.quantity(), coupons.claim(req.couponCodes()));

        Booking booking = Booking.pending(userId, req, nights, price, idemKey,
                Instant.now(clock).plus(Duration.ofMinutes(15)));
        return BookingResponse.from(bookings.save(booking));
    }
}
```
::::

Business exceptions are `RuntimeException`s, so the rollback covers the nights already decremented too.

:::pitfall[@Transactional doesn't roll back on checked exceptions]{level=mid}
With a checked exception Spring does **not** roll back unless you set `rollbackFor` ([Exceptions in Java](/en/posts/xu-ly-loi-spring-boot)). `@Transactional` also only works through the proxy: `this.create(...)` in the same class bypasses it.
:::

:::pitfall[Two concurrent requests with the same Idempotency-Key both miss the existing booking]{level=senior}
Both pass the `findBy...` check. The real guard is `UNIQUE (user_id, idempotency_key)` on the `booking` table: the second fails with `DataIntegrityViolationException`; catch it and return the existing booking.
:::

:::pitfall[Compare BigDecimal with compareTo, not equals]{level=junior}
Money is `BigDecimal` with an explicit `RoundingMode`; `2.0` and `2.00` are not `equals`, so use `compareTo`.
:::

::::deep[Making it tighter: claim the key first, the outbox, and evicting the cache after commit]
- **Claim the key first:** flip the order and claim the key with `INSERT ... ON CONFLICT DO NOTHING` before reserving inventory, so a retry never reaches the "is there a room left" logic.
- **Outbox:** the confirmation email and the "booking created" event must not be sent inside this transaction. Write them to an **outbox** table in the same transaction; a separate process reads the outbox and sends them.
- **A real bug:** [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan) analyses exactly this bug in a homestay booking project: a `request_id` column without UNIQUE makes a retry report "room already taken" for a booking that actually succeeded.
- The `(user_id, idempotency_key)` unique constraint is what makes the second request fail.
- The proxy is the wrapper Spring creates to open and close the transaction; checked exceptions not rolling back is a classic bug.
- **Evict the cache after commit:** once you cache hotel details or room prices (see the interview question on scaling search), delete the cache entry **after commit**. Don't delete it right after `save()` inside the `@Transactional` method. At that point the database hasn't committed, so a reader that misses reads the old value and puts it back in the cache. Use `@TransactionalEventListener(phase = AFTER_COMMIT)` or a transaction-aware cache manager; the reasoning and the remaining races are in [Cache-aside and keeping the cache consistent with the database](/en/posts/cache-aside-va-invalidation).
::::

### 3.4 The search query and the N+1 problem

The list page uses one SQL query that returns DTOs directly and keeps only room types with enough rooms on **every** night.

```sql
SELECT h.id, h.name, h.rating, l.city, MIN(avail.min_price) AS from_price
FROM hotel h
JOIN location  l  ON l.hotel_id = h.id
JOIN room_type rt ON rt.hotel_id = h.id AND rt.sleeps >= :sleeps
JOIN (
    SELECT room_type_id, MIN(price) AS min_price
    FROM   room_inventory
    WHERE  stay_date >= :checkin AND stay_date < :checkout
    GROUP  BY room_type_id
    HAVING COUNT(*) = :nights                       -- data exists for every night
       AND MIN(total_rooms - booked_rooms) >= :rooms -- even the fullest night has enough rooms
) avail ON avail.room_type_id = rt.id
WHERE l.city = :city AND h.status = 'ACTIVE'
GROUP BY h.id, h.name, h.rating, l.city
ORDER BY from_price
LIMIT :size OFFSET :offset;
```

:::pitfall[Walking a lazy @OneToMany across a list causes N+1 queries]{level=mid}
A lazy `@OneToMany List<RoomType>` on `Hotel`, walked per hotel: 1 + N queries. Details: `@EntityGraph(attributePaths = {"location", "roomTypes"})` or `join fetch`; list: a **DTO projection** ([ORM and JPA](/en/posts/orm-va-jpa)).
:::

### 3.5 Milestones

Overbooking protection lands in M4 and needs a concurrency test.

| Milestone | Scope | Done when |
| --- | --- | --- |
| M0 | Skeleton, CI | `./mvnw verify` green |
| M1 | Entities, migrations, seed | `@DataJpaTest` passes |
| M2 | Hotel details, shared errors | BDD Story 2 |
| M3 | Search, indexes | BDD Story 1, `EXPLAIN` no full scan |
| M4 | Booking, idempotency | BDD Story 3 + concurrency test |
| M5 | Coupons, reviews, expiry job | Tests pass |
| M6 | JWT, observability, load test | Meets the NFRs of part 1 |

Before deploying: Twelve-Factor, per-object authorization, SIGTERM reaching the JVM.

::::deep[Full milestones and what to do before a real deployment]
| Milestone | Scope | Definition of done |
| --- | --- | --- |
| M0 | Project skeleton: Spring Boot 3, Java 21, Flyway, MySQL via Docker Compose, CI running tests | `./mvnw verify` green in CI |
| M1 | Entities + migrations + seed data (1,000 fake hotels) | `@DataJpaTest` with Testcontainers passes |
| M2 | Hotel details API + shared error handling | BDD Story 2 passes |
| M3 | Search API + indexes + pagination | BDD Story 1 passes, `EXPLAIN` shows no full scan |
| M4 | Booking API + overbooking protection + idempotency | BDD Story 3 passes, including the concurrency test |
| M5 | Coupons, reviews, booking expiry job | Matching tests pass |
| M6 | Security (JWT), observability (Actuator, Micrometer), load test | Meets the NFRs in [section 1.5 of part 1](/en/posts/pet-project-thuc-hanh) |

Before a real deployment (after M6), check the project against [the Twelve-Factor App](/en/posts/twelve-factor-app):

- config and secrets come from environment variables, not `application-prod.yml`;
- the app shuts down gracefully on SIGTERM (`server.shutdown=graceful`, a readiness probe);
- Flyway migrations run as a separate Job, not on every replica's startup.

What M6 doesn't cover yet:

- A JWT only answers "who is calling". "Which hotels may this person edit" (roles, permissions, per-object ownership checks) is in [Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2).
- Graceful shutdown only works if SIGTERM reaches the JVM. Start `java` with the shell form in a Dockerfile and PID 1 is `sh`, which swallows the signal; see [Operating systems for backend engineers](/en/posts/he-dieu-hanh-kernel-process-thread).
::::

## 4. Testing strategy

**Key idea:** many unit tests at the bottom, few E2E at the top; the most valuable is a concurrency test on real MySQL via Testcontainers.

```mermaid
flowchart TB
  E2E[E2E / load tests<br/>few, run before release] --> INT
  INT[Integration tests<br/>Testcontainers MySQL, @SpringBootTest] --> SLICE
  SLICE[Slice tests<br/>@WebMvcTest, @DataJpaTest] --> UNIT
  UNIT[Unit tests<br/>PricingService, domain rules: the most numerous and fastest]
```

| Type | Example |
| --- | --- |
| Unit | Multi-night pricing, coupons, discount never exceeds the total |
| `@WebMvcTest` | Missing `Idempotency-Key` → 400 |
| `@DataJpaTest` + Testcontainers | `reserve` returns the right row count |
| Integration | Resending the same key → same booking |
| Concurrency | 20 threads racing for 1 room → exactly 1 wins |

:::tradeoff[Testing with H2 or real MySQL via Testcontainers]{level=mid}
H2 differs from MySQL in syntax, `CHECK` enforcement and locking: a test passing on H2 proves nothing about production.
:::

The concurrency test: 20 threads wait on one `CountDownLatch`, then race for the last room; assert exactly 1 succeeds and every night has `booked_rooms == 1`.

::::deep[Code for BookingConcurrencyIT: 20 threads racing for 1 room]
Testcontainers is a library that runs a real database in Docker during tests. Each kind of Spring Boot test (`@WebMvcTest`, `@DataJpaTest`, `@SpringBootTest`, Testcontainers with `@ServiceConnection`) is covered in [the Spring Boot testing post](/en/posts/test-spring-boot-slice-va-testcontainers). In the table above: unit tests cover pure logic without Spring, including nights with different prices, % and fixed coupons; `@WebMvcTest` covers HTTP mapping, validation and error codes, e.g. checkout before checkin → 400 with field errors; `@DataJpaTest` runs real queries on real MySQL, e.g. search excludes a hotel sold out for one night; integration covers the whole flow, e.g. booking → inventory drops; the concurrency test proves no overbooking. The airline post also has a job that releases expired holds; the IPN post has reconciliation and a failure-mode table.

```java
@SpringBootTest
@Testcontainers
class BookingConcurrencyIT {

    @Container @ServiceConnection
    static MySQLContainer<?> mysql = new MySQLContainer<>("mysql:8.4");

    @Autowired BookingService bookingService;
    @Autowired TestData testData;

    @Test
    void onlyOneBookingWinsTheLastRoom() throws Exception {
        long roomTypeId = testData.roomTypeWithRooms(1, LocalDate.of(2026, 12, 1), 2);
        int threads = 20;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Boolean>> results = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            long userId = testData.newUser();
            results.add(pool.submit(() -> {
                start.await();
                try {
                    bookingService.create(userId, UUID.randomUUID().toString(),
                            testData.request(roomTypeId, 1));
                    return true;
                } catch (RoomUnavailableException e) {
                    return false;
                }
            }));
        }
        start.countDown();

        long success = 0;
        for (Future<Boolean> f : results) if (f.get()) success++;
        pool.shutdown();

        assertThat(success).isEqualTo(1);
        assertThat(testData.bookedRooms(roomTypeId)).allMatch(b -> b == 1);
    }
}
```
::::

**Further reading:**

- [Airline booking](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi): conditional update, `FOR UPDATE SKIP LOCKED`, locking in a fixed order.
- [A VNPay-style payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay): after a `PENDING` booking: redirect, signatures, IPN.
- [Late IPNs and reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat): an IPN arriving after the booking expired.

## Exercises

### Exercise 1: From requirements to three APIs (the main practice task)

**Task:** For the booking system above, identify the entities and relationships, then draw the ERD. Then design three APIs: search hotels by location, guests and dates; get a hotel's details with its room types; and create a booking.

**Solution:** entities are in section 2.1 and the ERD in section 2.3 of [part 1](/en/posts/pet-project-thuc-hanh); the APIs are in section 1 of this post (`GET /api/v1/hotels` with query parameters, `GET /api/v1/hotels/{id}`, `POST /api/v1/bookings`). What this adds on top of a minimal answer: per-night inventory, booking statuses, an idempotency key, a conditional update.

### Exercise 2: Extending the requirements with cancellations

**Task:** Product wants "free cancellation if it's more than 24 hours before check-in". Write the BDD scenarios and point out what has to change.

::::deep[Solution to Exercise 2: cancellation BDD and the changes it drags in]
```gherkin
Scenario: Free cancellation
  Given a CONFIRMED booking with check-in in 3 days
  When the owner calls POST /api/v1/bookings/1001/cancel
  Then the status becomes CANCELLED, each night's rooms are released and the coupon use is restored

Scenario: Past the free-cancellation window
  Given check-in is in 10 hours
  When the owner cancels
  Then the response is 422 "cancellation window closed"

Scenario: Cancelling twice
  Given the booking is already CANCELLED
  When the owner cancels again
  Then the response is 200 with the same status (idempotent), and rooms are not released a second time
```

What changes:

- Add the `CONFIRMED → CANCELLED` (and `PENDING → CANCELLED`) transitions.
- The room-release update is conditional on `WHERE status IN ('PENDING','CONFIRMED')`, so it only happens once.
- "24 hours before check-in" must be computed in the **hotel's time zone**, which means adding a `time_zone` column to hotel.

A seemingly tiny requirement drags in a schema change: exactly the kind of thing to discover at the spec stage rather than while coding.
::::

## Remember

- [ ] Check-then-act causes overbooking; one conditional UPDATE doesn't.
- [ ] Compare affected rows with the **number of nights**; a `RuntimeException` rolls back the nights taken.
- [ ] The real idempotency guard is the unique constraint; catch `DataIntegrityViolationException` on duplicate keys.
- [ ] Three layers, never backwards, enforced with ArchUnit.
- [ ] "Today" is in the hotel's time zone; inject a `Clock`.
- [ ] Test on real MySQL; 20 threads for 1 room → exactly 1 wins.

## Useful phrases for interviews

- "Check-then-act is a race condition, so I'd use a conditional update and check the affected row count."
- "I keep entities inside the service layer and only expose DTOs at the API boundary."
- "I'd rather enforce the layering with an ArchUnit test than rely on reviewers to catch it."
- "For this kind of test I use Testcontainers, because H2 behaves differently from MySQL under concurrency."
- "That requirement looks small, but it actually forces a schema change, so it's better to catch it at the spec stage."
- "Search is a safe, idempotent read, so it's a GET with query parameters and it can be cached."
- "The expiry job is safe to run twice, because the status transition itself is a conditional update."
- "If two requests arrive with the same idempotency key, the unique constraint lets exactly one through and the other gets the existing booking."
