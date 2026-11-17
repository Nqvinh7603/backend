---
title: "A hotel booking pet project: from vague requirements to a Spring Boot plan"
description: "Requirements analysis, entities, ERD, API list and a Spring Boot implementation plan for a hotel booking system, seen through a senior engineer's eyes."
date: 2026-11-17
area: system-design
level: mid
kind: practice
series: backend-fundamentals
tags: [requirements-analysis, erd, overbooking, idempotency-key, conditional-update, testcontainers]
---

Once you've learned Java, databases, REST APIs and ORM, the next step is to put them together into a product. The course's practice sessions pick a familiar problem: a **hotel booking system** (a tiny Booking.com or Agoda). The brief is only a few lines: "users search for hotels by location, number of guests and dates; view a hotel's details and its room types; then make a booking."

It sounds simple, but this is exactly the kind of vague requirement juniors start coding against right away, while seniors stop and ask questions. This post follows the proper sequence: **requirements analysis → design (entities, ERD, APIs) → Spring Boot implementation plan → testing strategy**. The Java/SQL exercise walkthroughs and interview review from the same sessions are in [part 2](/en/posts/pet-project-thuc-hanh-phan-2).

## 1. Requirements analysis: turning vague words into a spec

### 1.1 The big picture

There are two kinds of clients (web and a mobile app) calling the same backend, and the backend stores its data in MySQL.

```mermaid
flowchart LR
  Web[Web frontend] --> API[Backend<br/>Spring Boot]
  Mobile[Mobile app] --> API
  API --> DB[(MySQL)]
```

Three core features are in the brief:

1. **Search hotels** by location, guests per room, check-in date and check-out date.
2. **View a hotel**, including its room types.
3. **Book a room.**

### 1.2 What does a senior do with a brief like this?

The first step isn't opening the IDE. It's **listing what's unclear** and asking (the product owner, a BA, or, for a pet project, making a decision and writing the assumption down). The questions I'd ask:

| Area | Question | Assumption I chose for the pet project |
| --- | --- | --- |
| Search | Is "location" a city, a district, or coordinates plus a radius? | City (exact, case-insensitive match). Radius search comes later. |
| Search | Is "guests" per room or for the whole party? Can you book several rooms? | `sleeps` = max guests per room; one booking can reserve several rooms of the same type. |
| Search | How are results sorted? Paginated? | By lowest price ascending by default; 20 results per page. |
| Pricing | Does the price change by date (weekends, peak season)? | Yes, prices are stored per night. |
| Pricing | Currency? Taxes and fees? | One currency (VND); a flat percentage service fee; coupons give a percentage or a fixed amount off. |
| Booking | Online payment? How long do we hold a room before payment? | Phase 1: pay at the hotel or a simulated payment; a `PENDING` booking expires after 15 minutes if not confirmed. |
| Booking | Do guests need to log in? | Yes; the contact details can differ from the account holder (booking for someone else). |
| Booking | Cancellations? Refunds? | Free cancellation up to 24 hours before check-in, in phase 2. |
| Scale | How many hotels, how many searches per second? | 10,000 hotels, 50 search req/s at peak, 5 bookings/s. |
| Time | Which time zone are check-in dates in? | The hotel's local date, as `LocalDate`, ISO format `yyyy-MM-dd`. |

The most important question, and the one most often skipped: **"What happens when two people try to book the last room at the same time?"** The answer shapes the whole data design later on.

### 1.3 Scope

- **In scope:** search, hotel details, booking, coupons, hotel reviews, basic hotel data management (admin).
- **Out of scope for phase 1:** real payments, cancellations and refunds, multiple currencies, map search, personalised recommendations.

Writing down what's out of scope matters as much as what's in. It prevents scope creep, and it's what you point to when someone asks "why don't we have X yet?".

### 1.4 User stories and acceptance criteria (BDD)

Writing acceptance criteria as Given / When / Then makes requirements **verifiable**, and later they turn straight into tests.

**Story 1: Search hotels.** *As a guest, I want to find hotels with availability in a city for specific dates, so I can choose where to stay.*

```gherkin
Scenario: Hotels with availability are found
  Given hotel "Lotus" in Hanoi has a Deluxe room type (sleeps = 2) with 3 rooms free every night from 2026-12-01 to 2026-12-03
  When I call GET /api/v1/hotels?city=hanoi&sleeps=2&checkin=2026-12-01&checkout=2026-12-03
  Then the 200 response contains "Lotus" with the lowest nightly price among matching room types

Scenario: A single sold-out night hides the hotel
  Given Lotus's Deluxe rooms are sold out on 2026-12-02
  When I search from 2026-12-01 to 2026-12-03
  Then "Lotus" is not listed (unless another matching room type is available)

Scenario: Invalid dates
  When I search with checkout <= checkin, a check-in in the past, or a stay longer than 30 nights
  Then the response is 400 with per-field error details
```

**Story 2: View a hotel.**

```gherkin
Scenario: The hotel exists
  When I call GET /api/v1/hotels/42
  Then the 200 response has the name, description, amenities, photos, address, rating and room types

Scenario: The hotel doesn't exist or is inactive
  When I call GET /api/v1/hotels/999
  Then the response is 404
```

**Story 3: Book a room.**

```gherkin
Scenario: Successful booking
  Given Deluxe has at least 2 rooms free every night from 2026-12-01 to 2026-12-03
  When I POST /api/v1/bookings for 2 Deluxe rooms for those 2 nights
  Then the response is 201 with a booking id, status PENDING and a total including fees and discounts
  And the free rooms for each night drop by 2

Scenario: Not enough rooms
  Given Deluxe has only 1 room left on 2026-12-02
  When I book 2 rooms
  Then the response is 409 and no night's inventory is changed

Scenario: Two guests race for the last room
  Given Deluxe has exactly 1 room left
  When two requests for 1 room arrive at the same time
  Then exactly one gets 201 and the other gets 409

Scenario: The same request is resent (flaky network)
  Given I booked successfully with Idempotency-Key "abc"
  When I send the same request again with the same key
  Then I get the original booking back, and no second booking is created

Scenario: Coupon is used up or not applicable
  When I book with a coupon that has no uses left
  Then the response is 422 and no booking is created
```

### 1.5 Non-functional requirements: make them measurable

"The system must be fast and reliable" is meaningless in a review. Each NFR needs a number and a way to check it:

| Category | Requirement | How we verify it |
| --- | --- | --- |
| Performance | Search API p95 < 300 ms at 50 req/s with 10,000 hotels | Load test (k6/Gatling) on seeded data |
| Performance | Booking API p95 < 500 ms | Load test |
| Correctness | **Never overbook**: booked rooms per night ≤ total rooms | Concurrency test + DB constraint |
| Correctness | Booking is idempotent per `Idempotency-Key` for 24 h | Integration test |
| Availability | 99.9% per month (~43 minutes of downtime) | Uptime monitoring |
| Security | Only the booking owner (or an admin) can view a booking; contact details are never logged in plain text | Authorisation tests, log review |
| Data | A booking's price is a snapshot from booking time and doesn't change when the hotel changes its rates | Unit + integration tests |
| Operations | Every request has a trace id; metrics for successful and failed bookings | Dashboard |

## 2. Data design

### 2.1 Entities and relationships

Pulling the main nouns out of the requirements:

- **Hotel**: name, description, amenities, star rating/score, photos, status.
- **Location**: the hotel's address: street, city, province, country, postal code, nearby landmarks. **One-to-one** with Hotel.
- **RoomType**: a kind of room in a hotel: name, description, photos, amenities, max guests (`sleeps`), price. **Hotel 1–N RoomType.**
- **User**: name, email, phone, country.
- **Booking**: who booked, which hotel and room type, check-in/check-out dates, number of nights, number of rooms, the nightly price at booking time, original price, fee, total discount, final price, payment method, contact details. **User 1–N Booking.**
- **Coupon**: a discount code: type (percentage or fixed amount), value, conditions, remaining quantity. **Booking N–M Coupon** through a `booking_coupon` junction table.
- **Review**: author, hotel, room type, score, comment. **Hotel 1–N Review**, **User 1–N Review.**

The course's original design already makes some very good decisions that are worth highlighting: **the booking stores the nightly price and each price component** (instead of joining to the room type's current price), **contact details are separate from the user** (booking on behalf of someone else), and Hotel has a `version` column plus audit columns (`created_at/by`, `updated_at/by`).

### 2.2 Design review: what breaks in production?

This is the part a senior adds. I'd propose five changes:

:::pitfall[A single available_rooms column can't answer "is there a room from date A to date B"]{level=mid}
**(1) A single `available_rooms` column on RoomType can't answer "is there a room from date A to date B?".** Availability differs night by night. With one number, a December booking eats January's rooms. The fix is a **`room_inventory`** table where each row is *one room type × one night*, with total rooms, booked rooms and **that night's price** (which also solves "prices change over time").
:::

**(2) Bookings have no status.** You need a `status`: `PENDING → CONFIRMED → CHECKED_IN → COMPLETED`, or `CANCELLED`/`EXPIRED`. Without it you can't expire held rooms, cancel, or enforce "only guests who stayed can review".

:::tradeoff[Photos and amenities: a text column, separate tables or a JSON column]{level=mid}
**(3) Photos and amenities shouldn't be a single text column.** A comma-separated list in one column breaks 1NF and can't be queried ("hotels with a pool"). Split them into `hotel_image` and an `amenity` table with a junction table. If you truly only ever read and write the whole list, a MySQL `JSON` column is an acceptable compromise.
:::

**(4) Reviews should be tied to a booking.** Add a unique `booking_id` so each stay gets at most one review and fake reviews are blocked.

:::pitfall[Money must be DECIMAL, never FLOAT/DOUBLE]{level=junior}
**(5) Money is `DECIMAL`, never `FLOAT/DOUBLE`.** And use an explicit `coupon_type` plus `discount_value` instead of two columns ("rate" and "amount") where one is always empty.
:::

### 2.3 ERD

```mermaid
erDiagram
  HOTEL ||--|| LOCATION : "located at"
  HOTEL ||--o{ ROOM_TYPE : "has"
  ROOM_TYPE ||--o{ ROOM_INVENTORY : "per night"
  HOTEL ||--o{ HOTEL_IMAGE : "has"
  USER ||--o{ BOOKING : "makes"
  HOTEL ||--o{ BOOKING : "receives"
  ROOM_TYPE ||--o{ BOOKING : "is booked in"
  BOOKING ||--o{ BOOKING_COUPON : "applies"
  COUPON ||--o{ BOOKING_COUPON : "used in"
  USER ||--o{ REVIEW : "writes"
  HOTEL ||--o{ REVIEW : "is reviewed in"
  BOOKING ||--o| REVIEW : "results in"

  HOTEL {
    bigint id PK
    varchar name
    text description
    decimal rating
    varchar status
    int version
    datetime created_at
    varchar created_by
    datetime updated_at
    varchar updated_by
  }
  LOCATION {
    bigint hotel_id PK, FK
    varchar street
    varchar city
    varchar province
    varchar country
    varchar postal_code
    varchar nearby
  }
  ROOM_TYPE {
    bigint id PK
    bigint hotel_id FK
    varchar name
    int sleeps
    decimal base_price
  }
  ROOM_INVENTORY {
    bigint room_type_id PK, FK
    date stay_date PK
    int total_rooms
    int booked_rooms
    decimal price
  }
  USER {
    bigint id PK
    varchar name
    varchar email UK
    varchar phone
    varchar country
  }
  BOOKING {
    bigint id PK
    bigint user_id FK
    bigint hotel_id FK
    bigint room_type_id FK
    date checkin_date
    date checkout_date
    int nights
    int quantity
    decimal original_price
    decimal fee
    decimal discount_total
    decimal final_price
    varchar status
    varchar payment_method
    varchar contact_name
    varchar contact_phone
    varchar contact_email
    varchar idempotency_key UK
    datetime created_at
  }
  COUPON {
    bigint id PK
    varchar code UK
    varchar coupon_type
    decimal discount_value
    decimal min_order
    int remaining
    datetime valid_until
  }
  BOOKING_COUPON {
    bigint booking_id PK, FK
    bigint coupon_id PK, FK
    decimal discount_applied
  }
  REVIEW {
    bigint id PK
    bigint hotel_id FK
    bigint user_id FK
    bigint booking_id FK, UK
    tinyint rating
    text comment
    datetime created_at
  }
  HOTEL_IMAGE {
    bigint id PK
    bigint hotel_id FK
    varchar url
    int sort_order
  }
```

Note: the booking no longer needs a single "nightly price" column, because the price can differ per night. If you want to show the breakdown, add a `booking_night(booking_id, stay_date, price)` snapshot table.

### 2.4 DDL (Flyway migration `V1__init.sql`, trimmed)

```sql
CREATE TABLE hotel (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  name        VARCHAR(200) NOT NULL,
  description TEXT,
  rating      DECIMAL(2,1),
  status      VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
  version     INT          NOT NULL DEFAULT 0,
  created_at  DATETIME(6)  NOT NULL,
  created_by  VARCHAR(100),
  updated_at  DATETIME(6),
  updated_by  VARCHAR(100)
);

CREATE TABLE location (
  hotel_id    BIGINT PRIMARY KEY,
  street      VARCHAR(255),
  city        VARCHAR(100) NOT NULL,
  province    VARCHAR(100),
  country     CHAR(2)      NOT NULL,
  postal_code VARCHAR(20),
  nearby      VARCHAR(500),
  CONSTRAINT fk_location_hotel FOREIGN KEY (hotel_id) REFERENCES hotel(id),
  INDEX idx_location_city (city)
);

CREATE TABLE room_type (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  hotel_id   BIGINT       NOT NULL,
  name       VARCHAR(100) NOT NULL,
  sleeps     INT          NOT NULL CHECK (sleeps > 0),
  base_price DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_room_type_hotel FOREIGN KEY (hotel_id) REFERENCES hotel(id),
  INDEX idx_room_type_hotel_sleeps (hotel_id, sleeps)
);

CREATE TABLE room_inventory (
  room_type_id BIGINT NOT NULL,
  stay_date    DATE   NOT NULL,
  total_rooms  INT    NOT NULL,
  booked_rooms INT    NOT NULL DEFAULT 0,
  price        DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (room_type_id, stay_date),
  CONSTRAINT fk_inventory_room_type FOREIGN KEY (room_type_id) REFERENCES room_type(id),
  CONSTRAINT chk_no_overbooking CHECK (booked_rooms BETWEEN 0 AND total_rooms)
);

CREATE TABLE booking (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id         BIGINT NOT NULL,
  hotel_id        BIGINT NOT NULL,
  room_type_id    BIGINT NOT NULL,
  checkin_date    DATE   NOT NULL,
  checkout_date   DATE   NOT NULL,
  nights          INT    NOT NULL,
  quantity        INT    NOT NULL CHECK (quantity > 0),
  original_price  DECIMAL(12,2) NOT NULL,
  fee             DECIMAL(12,2) NOT NULL,
  discount_total  DECIMAL(12,2) NOT NULL DEFAULT 0,
  final_price     DECIMAL(12,2) NOT NULL,
  status          VARCHAR(20)   NOT NULL,
  payment_method  VARCHAR(20)   NOT NULL,
  contact_name    VARCHAR(200)  NOT NULL,
  contact_phone   VARCHAR(30)   NOT NULL,
  contact_email   VARCHAR(200)  NOT NULL,
  idempotency_key VARCHAR(64)   NOT NULL,
  created_at      DATETIME(6)   NOT NULL,
  expires_at      DATETIME(6),
  CONSTRAINT uk_booking_idem UNIQUE (user_id, idempotency_key),
  CONSTRAINT chk_dates CHECK (checkout_date > checkin_date),
  INDEX idx_booking_user (user_id, created_at),
  INDEX idx_booking_status_expires (status, expires_at)
);
```

:::pitfall[MySQL only enforces CHECK constraints from 8.0.16]{level=mid}
The `chk_no_overbooking` constraint is the **last safety net** (MySQL only enforces `CHECK` from 8.0.16): even if the code has a bug, the database refuses negative or over-capacity values. Indexes, locking and normalisation are covered in the [Database](/en/posts/database) post.
:::

## 3. API list

Shared conventions (details in [Web and REST APIs](/en/posts/web-va-rest-api)): `/api/v1` prefix, JSON, ISO `yyyy-MM-dd` dates, errors as **Problem Details (RFC 9457)**, paginated lists.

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

## 4. The hardest part: preventing overbooking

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

## 5. Spring Boot implementation plan

### 5.1 Package layout: by feature, layered inside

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

### 5.2 Controller and DTOs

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

### 5.3 Service: transactions and business rules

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
Business exceptions are `RuntimeException`s, so `@Transactional` rolls back by default. With a checked exception, Spring does **not** roll back unless you set `rollbackFor`, which is a classic bug (see [Exceptions in Java](/en/posts/exception-trong-java)).
:::

:::pitfall[Two concurrent requests with the same Idempotency-Key both miss the existing booking]{level=senior}
Two concurrent requests with the same `Idempotency-Key` might both miss the existing booking. The `(user_id, idempotency_key)` unique constraint makes the second one fail with `DataIntegrityViolationException`; catch it and return the booking that already exists.
:::

- `@Transactional` only works through the proxy: calling a `@Transactional` method from inside the same class (`this.create(...)`) bypasses the transaction.

:::pitfall[Compare BigDecimal with compareTo, not equals]{level=junior}
Money is `BigDecimal` with an explicit `RoundingMode`, compared with `compareTo`, not `equals` (`2.0` and `2.00` are not `equals`).
:::

### 5.4 The search query and the N+1 problem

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

### 5.5 Milestones

| Milestone | Scope | Definition of done |
| --- | --- | --- |
| M0 | Project skeleton: Spring Boot 3, Java 21, Flyway, MySQL via Docker Compose, CI running tests | `./mvnw verify` green in CI |
| M1 | Entities + migrations + seed data (1,000 fake hotels) | `@DataJpaTest` with Testcontainers passes |
| M2 | Hotel details API + shared error handling | BDD Story 2 passes |
| M3 | Search API + indexes + pagination | BDD Story 1 passes, `EXPLAIN` shows no full scan |
| M4 | Booking API + overbooking protection + idempotency | BDD Story 3 passes, including the concurrency test |
| M5 | Coupons, reviews, booking expiry job | Matching tests pass |
| M6 | Security (JWT), observability (Actuator, Micrometer), load test | Meets the NFRs in section 1.5 |

## 6. Testing strategy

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

## Exercises

### Exercise 1: From requirements to three APIs (the main practice task)

**Task (paraphrased):** For the booking system above, identify the entities and relationships, draw the ERD, and design three APIs: search hotels by location, guests and dates; get a hotel's details with its room types; and create a booking.

**Solution:** sections 1–5 of this post. Entities are in 2.1, the ERD in 2.3, and the APIs in section 3 (search is `GET /api/v1/hotels` with query parameters, details is `GET /api/v1/hotels/{id}`, booking is `POST /api/v1/bookings`). What this adds on top of a minimal answer: a per-night inventory table, booking statuses, an idempotency key, and a conditional update to prevent overbooking.

### Exercise 2: Database design for a messaging app

**Task (paraphrased):** Design the database for a chat app where users can message each other one-to-one or create group chat rooms.

**Solution:** The trick is to **treat a one-to-one chat as a conversation too**, just one with exactly two members. Then you only need one message table.

```mermaid
erDiagram
  USERS ||--o{ CONVERSATION_MEMBER : "joins"
  CONVERSATION ||--o{ CONVERSATION_MEMBER : "has"
  CONVERSATION ||--o{ MESSAGE : "contains"
  USERS ||--o{ MESSAGE : "sends"
  MESSAGE ||--o{ MESSAGE : "replies to"
  USERS {
    bigint id PK
    varchar username UK
    varchar display_name
  }
  CONVERSATION {
    bigint id PK
    varchar type "DIRECT or GROUP"
    varchar title "null for DIRECT"
    varchar direct_key UK "minUserId:maxUserId, DIRECT only"
    bigint created_by FK
    datetime created_at
    bigint last_message_id
  }
  CONVERSATION_MEMBER {
    bigint conversation_id PK, FK
    bigint user_id PK, FK
    varchar role "OWNER, ADMIN, MEMBER"
    datetime joined_at
    bigint last_read_message_id
    boolean muted
  }
  MESSAGE {
    bigint id PK
    bigint conversation_id FK
    bigint sender_id FK
    text content
    varchar content_type "TEXT, IMAGE, FILE"
    bigint reply_to_id FK
    datetime created_at
    datetime edited_at
    datetime deleted_at
  }
```

```sql
CREATE TABLE conversation (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  type            VARCHAR(10) NOT NULL,
  title           VARCHAR(200),
  direct_key      VARCHAR(50) UNIQUE,      -- e.g. "12:57": prevents two duplicate 1-1 chats
  created_by      BIGINT NOT NULL,
  created_at      DATETIME(6) NOT NULL,
  last_message_id BIGINT
);

CREATE TABLE message (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  conversation_id BIGINT NOT NULL,
  sender_id       BIGINT NOT NULL,
  content         TEXT,
  content_type    VARCHAR(10) NOT NULL DEFAULT 'TEXT',
  reply_to_id     BIGINT,
  created_at      DATETIME(6) NOT NULL,
  edited_at       DATETIME(6),
  deleted_at      DATETIME(6),
  INDEX idx_message_conv_id (conversation_id, id)   -- load the latest messages, keyset pagination
);

-- Load 50 messages before message :beforeId (keyset pagination, no OFFSET)
SELECT id, sender_id, content, created_at
FROM message
WHERE conversation_id = :conv AND id < :beforeId AND deleted_at IS NULL
ORDER BY id DESC
LIMIT 50;

-- Unread count per conversation for the current user
SELECT m.conversation_id, COUNT(*) AS unread
FROM conversation_member cm
JOIN message m ON m.conversation_id = cm.conversation_id
              AND m.id > COALESCE(cm.last_read_message_id, 0)
              AND m.sender_id <> cm.user_id
WHERE cm.user_id = :me
GROUP BY m.conversation_id;
```

The reasoning behind each decision:

:::til[A unique direct_key column prevents duplicate 1-to-1 chats]{level=mid}
`direct_key` = "smaller id:larger id" with a unique constraint guarantees two people only ever have **one** direct chat, even if both hit "message" at the same moment.
:::

:::tradeoff[Read state: last_read_message_id or a per-message read table]{level=senior}
`last_read_message_id` on the membership row replaces a per-message "read by" table. That's far cheaper: one row per person per room instead of one per person per message.
:::

- Soft delete (`deleted_at`) lets you show "message was unsent" and supports moderation.
- At large scale (billions of messages), the `message` table is usually partitioned or sharded by `conversation_id`, or moved to a wide-column store such as Cassandra, because access is always per conversation and by time.

### Exercise 3 (my own): Extending the requirements with cancellations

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

:::interview[Why should a booking store its price instead of joining to the room type's current price?]{level=junior}

Because prices change over time. A booking is a settled transaction: the guest pays what was agreed at booking time, and invoices and reconciliation rely on that number. Joining to the current price would make old bookings "change price" whenever the hotel updates its rates.
:::

:::interview[How do you represent the many-to-many relationship between Booking and Coupon in a relational database?]{level=junior}

With a junction table `booking_coupon(booking_id, coupon_id)` whose composite primary key is made of two foreign keys. The junction table can also hold data about the relationship itself, such as the discount applied to that booking.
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

:::interview[How do you turn a vague requirement like "users can book a room" into a spec?]{level=senior}

Identify the actors and their goals; list the open questions (payment, how long rooms are held, cancellation, multiple rooms, time zones, concurrent bookings); state what's in and out of scope; write Given/When/Then acceptance criteria covering the happy path, edge cases and errors; and set measurable NFRs (p95 latency, load, zero overbooking, availability). Anything that can't be answered right away becomes a documented assumption with an owner to confirm it. The result is something reviewable that maps directly to tests.
:::

:::interview[The service runs as 3 instances. How do you stop the expired-booking job from running twice?]{level=senior}

Make the operation itself safe to run twice: a conditional status update, `WHERE status = 'PENDING' AND expires_at < now()`, and only release rooms for the rows whose status actually changed, in the same transaction. Add a second layer with a distributed lock such as ShedLock (a lock table in the database) so only one instance runs each cycle, or use `SELECT ... FOR UPDATE SKIP LOCKED` so instances split the work in batches.
:::

:::interview[Search traffic grows 100x. How do you scale it?]{level=senior}

Measure first: p95, `EXPLAIN` plans, cache hit ratio. Then, in order of cost: the right indexes (city, sleeps, the inventory primary key); read replicas for search (a few seconds of lag is fine because search results are only indicative, and the booking step re-checks availability for real); caching results per parameter set with a short TTL; and finally moving search to a search engine (Elasticsearch/OpenSearch) kept in sync via events or CDC. Bookings still go to the primary database to keep them consistent.
:::

## Useful phrases for interviews

- "Before I write any code, I list the open questions and write down my assumptions."
- "Let me put a number on that: by 'fast' we mean a p95 under 300 milliseconds at 50 requests per second."
- "The key invariant here is that booked rooms never exceed total rooms for any night."
- "Check-then-act is a race condition, so I'd use a conditional update and check the affected row count."
- "The booking stores a price snapshot, because rates change over time but the agreed price shouldn't."
- "I keep entities inside the service layer and only expose DTOs at the API boundary."
- "I'd rather enforce the layering with an ArchUnit test than rely on reviewers to catch it."
- "For this kind of test I use Testcontainers, because H2 behaves differently from MySQL under concurrency."
- "That requirement looks small, but it actually forces a schema change, so it's better to catch it at the spec stage."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
