---
title: "The hotel booking example: APIs, preventing overbooking and the Spring Boot plan"
description: "The API list, preventing overbooking with a conditional update, idempotency keys, package layout, controller, service, the search query, milestones and a testing strategy with Testcontainers."
date: 2026-11-17
area: system-design
level: mid
kind: practice
series: backend-fundamentals
tags: [overbooking, idempotency-key, conditional-update, testcontainers, archunit, n-plus-1]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · **2. APIs and overbooking** · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

[Part 1](/en/posts/pet-project-thuc-hanh) turned the hotel booking brief ("search hotels by location, guests and dates; view the details; book a room") into a spec with BDD scenarios and measurable NFRs, and designed the data around a per-night inventory table, `room_inventory`. This part carries on: the API list and the request/response contract, the hardest problem in the system, **preventing overbooking** when many people book at once, the Spring Boot implementation plan (packages, controller, service, queries), and a testing strategy that actually proves there is no overbooking.

The hotel system is **the instructor's worked example**; the course's actual pet project is the online-course (E-Learning) platform, whose endpoint list is in [Designing REST APIs — Exercise 2](/en/posts/thiet-ke-rest-api-spring-boot) and whose schema is in [SQL exercises on the E-Learning database](/en/posts/bai-tap-sql-e-learning). The techniques here (idempotency keys, conditional updates, package layout, Testcontainers) carry over to E-Learning unchanged.

Read part 1 first, especially sections 2.2 to 2.4 on `room_inventory`, booking statuses and the DDL, because every decision here builds on them.

## 1. API list

Shared conventions (details in [Web and REST APIs](/en/posts/thiet-ke-rest-api-spring-boot)): `/api/v1` prefix, JSON, ISO `yyyy-MM-dd` dates, errors as **Problem Details (RFC 9457)**, paginated lists.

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

:::tradeoff[Search with GET and query parameters or POST /search]{level=junior}
Why is search a `GET` with query parameters rather than `POST /hotels/search`? Because it's a **read-only, safe, idempotent** operation. With `GET` it can be cached (CDN, browser) and the link can be bookmarked and shared. The parameters build up step by step: `?city=hanoi`, then `&sleeps=2`, then `&checkin=...&checkout=...`. They're all filters, so they belong in the query string, whereas `hotelId` identifies a resource and goes in the path.
:::

A sample booking request and response:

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

## 2. The hardest part: preventing overbooking

:::pitfall[Check-then-act on inventory causes overbooking]{level=mid}
The naive approach: read the number of free rooms, and if there are enough, write the booking and decrement.

```java
// WRONG under concurrency: check-then-act
int available = inventoryRepo.available(roomTypeId, date);
if (available >= qty) {
    inventoryRepo.setBooked(roomTypeId, date, booked + qty);   // two threads both pass the if
}
```

Two requests read at the same time, both see "1 room left", both write: overbooked.
:::

:::tradeoff[Preventing overbooking: conditional update, pessimistic lock, optimistic lock or Redis]{level=senior}
Ways to prevent overbooking when many requests book the same room type at once:

| Approach | Idea | Pros | Cons |
| --- | --- | --- | --- |
| **Conditional (atomic) update** | `UPDATE ... SET booked = booked + q WHERE ... AND total - booked >= q`, then check the affected row count | One SQL statement, no read first, very fast | The condition lives in SQL |
| Pessimistic locking | `SELECT ... FOR UPDATE`, then update | Easy to follow; complex checks can stay in Java | Holds locks longer; deadlock risk if lock order differs |
| Optimistic locking | A `version` column, update `WHERE version = ?`, retry on failure | No locks held | High contention (hot rooms, holidays) means endless retries |
| Holds in Redis | Place a TTL "hold" first, write to the DB later | Handles huge load | Another system, and two sources of truth to keep in sync |

For a pet project, and for plenty of real systems, the **conditional update** is the best choice. In InnoDB, an `UPDATE` reads the latest committed version of each row and holds a write lock on it until the transaction ends, so the second request waits, then re-evaluates the condition against the new data and updates nothing.
:::

```sql
UPDATE room_inventory
SET    booked_rooms = booked_rooms + :qty
WHERE  room_type_id = :roomTypeId
  AND  stay_date >= :checkin AND stay_date < :checkout
  AND  total_rooms - booked_rooms >= :qty;
-- Success if and only if the affected row count == number of nights
```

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

`PENDING` bookings that expire without confirmation must release their rooms. That's a job for a scheduled task (see [Cron jobs](/en/posts/cron-job)): every minute, pick `PENDING` bookings with `expires_at < now()`, move them to `EXPIRED` and give the `booked_rooms` back. Use a conditional update on the status too (`WHERE status = 'PENDING'`) so it can't run twice when there are several instances.

## 3. Spring Boot implementation plan

### 3.1 Package layout: by feature, layered inside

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

Packaging by feature means a booking change only touches the `booking` folder. Inside each feature the layers remain:

```mermaid
flowchart TB
  C[Controller<br/>HTTP, DTO validation, status codes] --> S[Service<br/>use cases, transactions, business rules]
  S --> R[Repository<br/>Spring Data JPA, native queries]
  R --> DB[(MySQL)]
```

The dependency rule: controller → service → repository, **never backwards and never skipping a layer**, and JPA entities never leave the service layer (controllers accept and return DTOs). You can lock this in with an **ArchUnit** test instead of relying on code review:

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

One easy mistake in the DTO above: `@FutureOrPresent`, like every `LocalDate.now()`, takes "today" from the JVM's time zone. With the server on UTC, a guest in Vietnam can book a night that has already passed between 00:00 and 07:00 local time, while a guest further west gets a valid booking rejected. "Today" must be the date in the **hotel's** time zone: store a `ZoneId` per hotel and check in the service with `LocalDate.now(clock.withZone(hotel.zone()))` and an injected `Clock`, instead of `@FutureOrPresent`. Count nights with the half-open convention `[checkin, checkout)`, consistently across the inventory query, the nights calculation and the price. The full case study, with a table of real outputs, is in [Dates and times in the backend](/en/posts/datetime-timezone-cho-backend).

### 3.3 Service: transactions and business rules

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

Things to watch:

:::pitfall[@Transactional doesn't roll back on checked exceptions]{level=mid}
Business exceptions are `RuntimeException`s, so `@Transactional` rolls back by default. With a checked exception, Spring does **not** roll back unless you set `rollbackFor`, which is a classic bug (see [Exceptions in Java](/en/posts/xu-ly-loi-spring-boot)).
:::

:::pitfall[Two concurrent requests with the same Idempotency-Key both miss the existing booking]{level=senior}
Two concurrent requests with the same `Idempotency-Key` might both miss the existing booking. The `(user_id, idempotency_key)` unique constraint makes the second one fail with `DataIntegrityViolationException`; catch it and return the booking that already exists.
:::

Note: the real guard for idempotency is the `UNIQUE (user_id, idempotency_key)` constraint on the `booking` table, not the `findBy...` call at the top of the method. You can make it tighter by flipping the order: claim the key with `INSERT ... ON CONFLICT DO NOTHING` first, then reserve inventory, so a retry never reaches the "is there a room left" logic. The confirmation email and the "booking created" event must not be sent inside this transaction either: write them to an **outbox** table in the same transaction and let a separate process read the outbox and send them. [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan) analyses exactly this bug in a homestay booking project: a `request_id` column without UNIQUE makes a retry report "room already taken" for a booking that actually succeeded.

- `@Transactional` only works through the proxy: calling a `@Transactional` method from inside the same class (`this.create(...)`) bypasses the transaction.

:::pitfall[Compare BigDecimal with compareTo, not equals]{level=junior}
Money is `BigDecimal` with an explicit `RoundingMode`, compared with `compareTo`, not `equals` (`2.0` and `2.00` are not `equals`).
:::

Once you cache hotel details or room prices (see the interview question on scaling search), deleting the cache entry after a change must happen **after commit**, not right after `save()` inside the `@Transactional` method: at that point the database hasn't committed, so a reader that misses reads the old value and puts it back in the cache. Use `@TransactionalEventListener(phase = AFTER_COMMIT)` or a transaction-aware cache manager; the reasoning and the remaining races are in [Cache-aside and keeping the cache consistent with the database](/en/posts/cache-aside-va-invalidation).

### 3.4 The search query and the N+1 problem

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
On the hotel details API, if `Hotel` maps a lazy `@OneToMany List<RoomType>` and you loop over a list of hotels, Hibernate fires 1 + N queries. Use `@EntityGraph(attributePaths = {"location", "roomTypes"})` or a `join fetch` for the details page, and a **DTO projection** (like the native query above) for list pages. More in [ORM and JPA](/en/posts/orm-va-jpa).
:::

### 3.5 Milestones

| Milestone | Scope | Definition of done |
| --- | --- | --- |
| M0 | Project skeleton: Spring Boot 3, Java 21, Flyway, MySQL via Docker Compose, CI running tests | `./mvnw verify` green in CI |
| M1 | Entities + migrations + seed data (1,000 fake hotels) | `@DataJpaTest` with Testcontainers passes |
| M2 | Hotel details API + shared error handling | BDD Story 2 passes |
| M3 | Search API + indexes + pagination | BDD Story 1 passes, `EXPLAIN` shows no full scan |
| M4 | Booking API + overbooking protection + idempotency | BDD Story 3 passes, including the concurrency test |
| M5 | Coupons, reviews, booking expiry job | Matching tests pass |
| M6 | Security (JWT), observability (Actuator, Micrometer), load test | Meets the NFRs in [section 1.5 of part 1](/en/posts/pet-project-thuc-hanh) |

Before a real deployment (after M6), check the project against [the Twelve-Factor App](/en/posts/twelve-factor-app): config and secrets come from environment variables instead of `application-prod.yml`, the app shuts down gracefully on SIGTERM (`server.shutdown=graceful`, a readiness probe), and Flyway migrations run as a separate Job rather than on every replica's startup.

At M6 a JWT only answers "who is calling"; "which hotels may this person edit" (roles, permissions, per-object ownership checks) is covered in [Authorization, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2). Graceful shutdown only works if SIGTERM actually reaches the JVM: start `java` with the shell form in a Dockerfile and PID 1 is `sh`, which swallows the signal; see [Operating systems for backend engineers](/en/posts/he-dieu-hanh-kernel-process-thread). Running the container as a non-root user and rotating logs without filling the disk are in [Linux for backend engineers](/en/posts/linux-file-system-va-shell).

## 4. Testing strategy

```mermaid
flowchart TB
  E2E[E2E / load tests<br/>few, run before release] --> INT
  INT[Integration tests<br/>Testcontainers MySQL, @SpringBootTest] --> SLICE
  SLICE[Slice tests<br/>@WebMvcTest, @DataJpaTest] --> UNIT
  UNIT[Unit tests<br/>PricingService, domain rules: the most numerous and fastest]
```

| Type | What it tests | Examples |
| --- | --- | --- |
| Unit | Pure logic, no Spring | Pricing: nights with different prices, % coupon, fixed coupon, discount never exceeds the total |
| `@WebMvcTest` | HTTP mapping, validation, error codes | checkout before checkin → 400 with field errors; missing `Idempotency-Key` → 400 |
| `@DataJpaTest` + Testcontainers | Real queries on real MySQL | `reserve` returns the right row count; search excludes a hotel sold out for one night |
| Integration | The whole flow | Booking → inventory drops; resending the same key → same booking |
| Concurrency | No overbooking | 20 threads racing for 1 room → exactly 1 succeeds |

:::tradeoff[Testing with H2 or real MySQL via Testcontainers]{level=mid}
Use real MySQL through Testcontainers instead of H2. H2 differs from MySQL in syntax, `CHECK` enforcement and locking behaviour, so a test that passes on H2 proves nothing about production.
:::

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

**Further reading:** posts that go deeper into each part of the booking flow.

- [Airline booking: holding seats correctly when many people book at once](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi): the same no-double-selling problem, comparing a conditional update, `FOR UPDATE SKIP LOCKED`, locking in a fixed order and a job that releases expired holds.
- [Integrating a VNPay-style payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay): the step after a `PENDING` booking, covering the redirect, signatures and the IPN.
- [Payments after the integration: late IPNs and reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat): an IPN that arrives after the booking has expired, reconciliation and a failure-mode table.

## Exercises

### Exercise 1: From requirements to three APIs (the main practice task)

**Task (paraphrased):** For the booking system above, identify the entities and relationships, draw the ERD, and design three APIs: search hotels by location, guests and dates; get a hotel's details with its room types; and create a booking.

**Solution:** it spans both parts. Entities are in section 2.1 and the ERD in section 2.3 of [part 1](/en/posts/pet-project-thuc-hanh), and the APIs are in section 1 of this post (search is `GET /api/v1/hotels` with query parameters, details is `GET /api/v1/hotels/{id}`, booking is `POST /api/v1/bookings`). What this adds on top of a minimal answer: a per-night inventory table, booking statuses, an idempotency key, and a conditional update to prevent overbooking.

### Exercise 2 (my own): Extending the requirements with cancellations

**Task:** Product wants "free cancellation if it's more than 24 hours before check-in". Write the BDD scenarios and point out what has to change.

**Solution:**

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

What changes: add the `CONFIRMED → CANCELLED` (and `PENDING → CANCELLED`) transitions; the room-release update is conditional on `WHERE status IN ('PENDING','CONFIRMED')` so it only happens once; and "24 hours before check-in" must be computed in the **hotel's time zone**, which means adding a `time_zone` column to hotel. A seemingly tiny requirement drags in a schema change, which is exactly the kind of thing you want to discover at the spec stage rather than while coding.

## Interview questions

### Junior

:::interview[Why is the search API a GET with query parameters rather than a POST?]{level=junior}

Search only reads data and doesn't change state, so it's safe and idempotent, which is exactly what GET means. GET responses can be cached, and the link can be bookmarked and shared. Filters go in the query string; resource identifiers (like hotelId) go in the path. POST only makes sense when the filter is too complex or too long for a URL.
:::

:::interview[Why does the create-booking API return 201 Created with a Location header instead of 200?]{level=junior}
201 says a new resource was created, which is more specific than 200's plain "success". The `Location` header carries the new resource's URL (`/api/v1/bookings/1001`) so the client can follow it without building paths itself. The body usually includes the created representation, saving the client an extra GET. When a client resends the same Idempotency-Key, the server can replay the original response (201 with the same body) or answer 200, as long as it's consistent and documented.
:::

### Mid

:::interview[What is each layer (controller, service, repository) responsible for? Why not return entities from controllers?]{level=mid}

The controller handles HTTP: it accepts and validates DTOs, calls the service, and maps results and errors to status codes. The service holds use cases, business rules and transaction boundaries. The repository handles data access. Returning entities turns your database structure into your API contract (rename a column and clients break), and it invites lazy-loading errors outside the transaction, JSON cycles on bidirectional relationships and leaked sensitive fields. DTOs decouple the API contract from the data model.
:::

:::interview[What is an idempotency key and how would you implement it for the booking API?]{level=mid}

The client generates a unique key (a UUID) for each booking intent and sends it in a header. The server stores the key with the booking under a unique constraint on (user_id, key). If the same key arrives again, the server returns the original result instead of creating a new booking, so clients can safely retry after a timeout. You also have to handle two requests with the same key arriving concurrently: the unique constraint rejects the second one, so you catch that error and return the existing booking.
:::

:::interview[Why test against real MySQL (Testcontainers) instead of H2?]{level=mid}

H2 differs from MySQL in syntax, date functions, CHECK enforcement, collations and locking/isolation behaviour. The most critical parts of this system (the conditional update, unique constraints, the search query) are exactly where H2 can give different results. Testcontainers runs the same MySQL version as production, so the tests mean something.
:::

:::interview[Why might a @Transactional method fail to roll back on an exception?]{level=mid}

Common causes: the exception is checked (by default Spring only rolls back on RuntimeException and Error, so you need `rollbackFor`); the exception is caught and swallowed inside the method; the method is called internally via `this` and bypasses the proxy; the method isn't public (with proxy-based transactions in older Spring versions); or the table engine doesn't support transactions.
:::

### Senior

:::interview[Two people book the last room at the same time. How do you prevent overbooking?]{level=senior}

Store inventory per room type per night. Inside a transaction, run one conditional UPDATE, `booked = booked + q WHERE ... AND total - booked >= q`, over the date range, then check that the affected row count equals the number of nights; if not, roll back and return 409. InnoDB locks each row on update and re-evaluates the condition against the latest version, so the second request fails. Add a CHECK constraint `booked <= total` as a safety net. Alternatives: SELECT FOR UPDATE, optimistic locking with a version column (poor under high contention), or Redis holds at very large scale. And you need a concurrency test that proves it.
:::

:::interview[The service runs as 3 instances. How do you stop the expired-booking job from running twice?]{level=senior}

Make the operation itself safe to run twice: a conditional status update, `WHERE status = 'PENDING' AND expires_at < now()`, and only release rooms for the rows whose status actually changed, in the same transaction. Add a second layer with a distributed lock such as ShedLock (a lock table in the database) so only one instance runs each cycle, or use `SELECT ... FOR UPDATE SKIP LOCKED` so instances split the work in batches.
:::

:::interview[Search traffic grows 100x. How do you scale it?]{level=senior}

Measure first: p95, `EXPLAIN` plans, cache hit ratio. Then, in order of cost: the right indexes (city, sleeps, the inventory primary key); read replicas for search (a few seconds of lag is fine because search results are only indicative, and the booking step re-checks availability for real); caching results per parameter set with a short TTL; and finally moving search to a search engine (Elasticsearch/OpenSearch) kept in sync via events or CDC. Bookings still go to the primary database to keep them consistent.
:::

## Useful phrases for interviews

- "Check-then-act is a race condition, so I'd use a conditional update and check the affected row count."
- "I keep entities inside the service layer and only expose DTOs at the API boundary."
- "I'd rather enforce the layering with an ArchUnit test than rely on reviewers to catch it."
- "For this kind of test I use Testcontainers, because H2 behaves differently from MySQL under concurrency."
- "That requirement looks small, but it actually forces a schema change, so it's better to catch it at the spec stage."
- "Search is a safe, idempotent read, so it's a GET with query parameters and it can be cached."
- "The expiry job is safe to run twice, because the status transition itself is a conditional update."
- "If two requests arrive with the same idempotency key, the unique constraint lets exactly one through and the other gets the existing booking."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
