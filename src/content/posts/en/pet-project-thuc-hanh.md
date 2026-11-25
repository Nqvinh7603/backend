---
title: "Requirements analysis and data design through a hotel booking example"
description: "Using a hotel booking example to turn a vague brief into a verifiable spec (open questions, scope, BDD, measurable NFRs), then designing the entities, reviewing the design, the ERD and the DDL, seen through a senior engineer's eyes, then applying the method to the E-Learning pet project."
date: 2026-11-17
area: system-design
level: mid
kind: practice
series: backend-fundamentals
tags: [requirements-analysis, bdd, non-functional-requirements, erd, schema-design]
---

> **Backend practice** series: **1. Requirements and data design** · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

The worked example is a brief of a few lines: "users search for hotels by location, number of guests and dates; view a hotel's details and its room types; then make a booking" (a tiny Booking.com). This post turns it into a spec and a data design; the APIs, overbooking and testing are in [part 2](/en/posts/pet-project-api-va-trien-khai).

> **Note:** the main pet project is the **online-course (E-Learning) platform** (the "Hello course online project" exercise). The hotel example teaches the *method*; section 3 applies it to E-Learning.

:::summary
- The sequence: open questions → scope (including "out of scope") → BDD → measurable NFRs → design.
- An NFR needs a number, a load and a way to measure: "p95 < 300 ms at 50 req/s", not "must be fast".
- Inventory lives per **room type × night** (`room_inventory`), not in an `available_rooms` column.
- Last safety net: a `CHECK` (MySQL 8.0.16+) and a unique idempotency key in the database.
- A booking stores a **price snapshot**; money is `DECIMAL`, never `FLOAT/DOUBLE`.
- E-Learning trap: enrolment status and lesson progress must be updated in one transaction.

**Picture it:** a spec is the blueprint before building a house: ask how many people will live there and the budget before pouring the foundation.
:::

::::sheet
### From a vague brief to a spec
The brief is a few lines: search hotels, view details, book. Don't open the IDE yet: go from **open questions** to a testable spec, then design.

```mermaid
flowchart TD
  A["Open questions"] --> B["Scope: in and out"]
  B --> C["BDD Given/When/Then"]
  C --> D["Measurable NFRs"]
  D --> E["Data design"]
```

### What to ask and what's in scope
Each question changes the schema or the flow. The most important one, often skipped: **"what if two people book the last room at once?"**

- Do prices change by date, currency, taxes and fees
- How long a room is held, cancellation and refunds
- How many hotels, how many req/s, which time zone
- Write "out of scope" down to stop scope creep

### BDD and measurable NFRs
Write acceptance criteria as **Given / When / Then** so they turn straight into tests. NFRs need **a number, a load condition and a way to measure**.

| Requirement | Verified by |
| --- | --- |
| Search p95 < 300 ms at 50 req/s | Load test |
| Never overbook | Concurrency test + constraint |
| Idempotent per key for 24h | Integration test |
| 99.9% available (~43 min/month) | Uptime monitor |

### Inventory per night
One `available_rooms` column can't answer "any rooms from date A to B?". Store **room type × each night**, with a nightly price.

```sql
CREATE TABLE room_inventory (
  room_type_id BIGINT, stay_date DATE,
  total_rooms INT, booked_rooms INT,
  price DECIMAL(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms
         BETWEEN 0 AND total_rooms));
```

### Reviewing the design
Five changes before production; the biggest is per-night inventory. A booking stores a **price snapshot** taken at booking time.

| Problem | Fix |
| --- | --- |
| No booking status | `PENDING → CONFIRMED → ...` |
| Images, amenities as a string | Own table or JSON |
| "Fake" reviews | Unique `booking_id` |
| Money as `DOUBLE` | `DECIMAL` |

### Remember
- Ask first, write down assumptions, then design.
- Booking N–M Coupon via the `booking_coupon` join table.
- `CHECK` is the last safety net; MySQL enforces it from 8.0.16.
- E-Learning: same method, same order of steps.
### Interview points
- Why does a booking store the price? → Hotel price changes don't alter past bookings.
- Why inventory per night? → Free rooms differ from night to night.
- "The system must be fast" becomes? → A p95 threshold, a load, a method.
### Common mistakes
- NFRs like "fast and stable": nothing to review or test.
- Money as `FLOAT/DOUBLE`: rounding errors.
- E-Learning: updating lesson progress and enrollment in two transactions.
::::

## 1. Requirements analysis: turning vague words into a spec

**Key idea:** don't open the IDE yet; list what's unclear, fix the scope, write BDD and put numbers on the NFRs so the requirements can be reviewed and become tests.

### 1.1 The big picture

```mermaid
flowchart LR
  Web[Web frontend] --> API[Backend<br/>Spring Boot]
  Mobile[Mobile app] --> API
  API --> DB[(MySQL)]
```

Three features: **search hotels** (location, guests per room, check-in/check-out dates), **view a hotel** with its room types, **book a room**.

### 1.2 Open questions

Ask the product owner/BA about what's unclear (search, pricing, booking, scale, time zone); for a pet project, decide yourself and **write the assumption down**. The most important question, often skipped: **"What happens when two people book the last room at the same time?"**

### 1.3 Scope

| Scope | Includes |
| --- | --- |
| In | Search, hotel details, booking, coupons, reviews, basic admin |
| Out (phase 1) | Real payments, cancellations and refunds, multiple currencies, map search, personalised recommendations |

The out-of-scope list prevents scope creep.

::::deep[Open questions and the assumptions I chose for the pet project]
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

The "last room" question shapes the whole data design later on. The out-of-scope list prevents scope creep (requirements that keep growing) and is what you point to when someone asks "why don't we have X yet?".
::::

### 1.4 Acceptance criteria (BDD)

Given / When / Then acceptance criteria (BDD) are **verifiable** and turn straight into tests; each story covers the happy path, edge cases and errors. **Story 3: Book a room** matters most, because it has concurrent bookings and retried requests:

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

::::deep[Story 1 (search hotels) and Story 2 (view a hotel) in Gherkin]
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
::::

### 1.5 Measurable NFRs

"Must be fast and reliable" is meaningless in a review: each NFR (quality requirement) needs a number and a way to check it.

| Requirement | Verification |
| --- | --- |
| Search p95 < 300 ms at 50 req/s, 10,000 hotels | Load test (k6/Gatling) |
| **Never overbook** | Concurrency test + DB constraint |
| Idempotent per `Idempotency-Key` for 24 h | Integration test |
| 99.9% availability per month (~43 minutes of downtime) | Uptime monitoring |

p95: 95% of requests are faster than the threshold. Idempotent: resending still produces only one result.

::::deep[Full NFR table]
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

An NFR is a quality requirement: speed, reliability, security… BDD describes behaviour through concrete scenarios.
::::

## 2. Data design

**Key idea:** pull the nouns out as entities, then review what breaks in production: inventory and prices per night, bookings with a status and a price snapshot.

### 2.1 Entities and relationships

Seven entities; Booking is the centre, linking a user to a room type:

| Relationship | Note |
| --- | --- |
| Hotel 1–1 Location | Address |
| Hotel 1–N RoomType | `sleeps` = max guests per room |
| User 1–N Booking | Stores the nightly price and each price component at booking time |
| Booking N–M Coupon | Through a `booking_coupon` junction table |
| Hotel 1–N Review, User 1–N Review | Score, comment |

Already right: the booking **stores the price** instead of joining to the current price; **contact details are separate from the user** so you can book for someone else.

::::deep[Attributes of each entity]
- **Hotel**: name, description, amenities, star rating/score, photos, status; a `version` column plus audit columns (`created_at/by`, `updated_at/by`).
- **Location**: street, city, province, country, postal code, nearby landmarks.
- **RoomType**: name, description, photos, amenities, max guests (`sleeps`), price.
- **User**: name, email, phone, country.
- **Booking**: who booked, hotel, room type, check-in/check-out dates, nights, number of rooms, nightly price at booking time, original price, fee, total discount, final price, payment method, contact details.
- **Coupon**: type (percentage or fixed amount), value, conditions, remaining quantity.
- **Review**: author, hotel, room type, score, comment.
- The booking stores the price instead of joining to the room type's current price.
::::

### 2.2 Design review: five things that break in production

| # | Problem | Fix |
| --- | --- | --- |
| 1 | One `available_rooms` column on RoomType | **`room_inventory`**: room type × night, total, booked, **that night's price** |
| 2 | Bookings have no status | `PENDING → CONFIRMED → CHECKED_IN → COMPLETED`, or `CANCELLED`/`EXPIRED` |
| 3 | Photos, amenities in a text column | `hotel_image`, `amenity` + junction table, or `JSON` |
| 4 | Fake reviews | Unique `booking_id` |
| 5 | Money as `FLOAT/DOUBLE` | `DECIMAL`; `coupon_type` + `discount_value` |

:::pitfall[A single available_rooms column can't answer "is there a room from date A to date B"]{level=mid}
Availability differs night by night; with one number, a December booking eats January's rooms. `room_inventory` also solves prices changing over time.
:::

::::deep[Why changes 2–5]
- **(2)** Without a `status` you can't expire held rooms, cancel, or enforce "only guests who stayed can review".
- **(3)** A comma-separated list breaks 1NF (each cell holds one value) and can't be queried ("hotels with a pool"). A MySQL `JSON` column is only an acceptable compromise if you truly only ever read and write the whole list.
- **(4)** A unique `booking_id`: each stay gets at most one review, and fake reviews are blocked.
- **(5)** Avoid two columns ("rate" and "amount") where one is always empty.
::::

### 2.3 ERD

The ERD after the five changes: `ROOM_INVENTORY`, `HOTEL_IMAGE` and `BOOKING_COUPON` are added; Review points to Booking.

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

The price can differ per night, so the booking drops the single "nightly price" column; for a breakdown, add `booking_night(booking_id, stay_date, price)`.

### 2.4 DDL

The DDL (Flyway `V1__init.sql`, trimmed) pushes the rules into the database: composite primary key `(room_type_id, stay_date)`, a `CHECK` against overbooking, a unique `(user_id, idempotency_key)` against duplicate bookings.

::::deep[Full DDL: hotel, location, room_type, room_inventory, booking]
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
::::

:::pitfall[MySQL only enforces CHECK constraints from 8.0.16]{level=mid}
`chk_no_overbooking` is the **last safety net**: even if the code has a bug, the database refuses negative or over-capacity values. Versions before 8.0.16 parse `CHECK` and ignore it. Indexes, locking, normalisation: [Database](/en/posts/database).
:::

## 3. Applying the method to the E-Learning pet project

**Key idea:** same method; the easiest place to go wrong is keeping enrolment status in step with per-lesson progress.

The starting schema: learners, teachers and admins in separate tables; course → chapter → lesson; enrolments with a rating/review; per-lesson START/PROCESSING/DONE progress. See the [queries](/en/posts/bai-tap-sql-e-learning), the [endpoints](/en/posts/thiet-ke-rest-api-spring-boot), the [step-by-step ERD](/en/posts/database-erd-join-group-by).

The main open questions: how many teachers per course, what "lesson completed" means, when enrolment status changes, who can rate.

::::deep[Open questions and assumptions for E-Learning]
| Topic | Question | Assumption for the pet project |
| --- | --- | --- |
| Teachers | Can a course have several instructors? (the conceptual diagram says N–M, the physical schema says 1–N) | 1–N: one teacher per course |
| Accounts | Can one person both learn and teach? | No; keep the three tables from the starting schema and log it as design debt |
| "Lesson completed" | How much of a video counts as DONE? Is opening a PDF enough? | The learner clicks "Complete"; videos need at least 90% watched |
| Enrolment status | When does it go START → PROCESSING → DONE? | First lesson opened → PROCESSING; every ACTIVE lesson DONE → DONE |
| Ratings | Can you rate before finishing? Can you change it? | Only enrolled learners can rate; one 1–5 rating per enrolment, editable |
| Content changes | How does the % change when a teacher adds or hides lessons? | Computed over ACTIVE lessons; a DONE course is not pulled back |
| Locked accounts | Can an INACTIVE learner still see their courses? | They can't log in; their learning data is kept |
::::

**BDD for the main flow:**

```gherkin
Scenario: A learner enrols in a course
  Given learner "an" is ACTIVE and course "Java Core" is ACTIVE
  When "an" calls POST /api/v1/courses/12/enrollments
  Then the response is 201 and the enrolment has status START

Scenario: Enrolling twice
  Given "an" is already enrolled in course 12
  When "an" calls POST /api/v1/courses/12/enrollments again
  Then the response is 409 and no second enrolment exists

Scenario: Finishing the last lesson completes the course
  Given course 12 has 3 ACTIVE lessons and "an" has 2 of them DONE
  When "an" calls PUT /api/v1/me/courses/12/lessons/7/progress with {"status": "DONE"}
  Then lesson 7's progress is DONE and the enrolment in course 12 becomes DONE

Scenario: A lesson from another course can't be marked
  Given lesson 99 belongs to course 15, which "an" is not enrolled in
  When "an" calls PUT /api/v1/me/courses/12/lessons/99/progress
  Then the response is 404 and no progress record is created
```

**NFRs:** "my courses" at p95 < 300 ms for a learner with 50 enrolments; progress updates at p95 < 150 ms and idempotent.

:::pitfall[An enrolment's DONE status must be derived consistently from per-lesson progress]{level=mid}
`user_course.status` and `user_course_lesson.status` are two sources for one fact; updating them out of step gives a DONE course with unfinished lessons, or the other way round.

- Update both in **one transaction**.
- Write the transition rules down, including adding a lesson to a finished course.
- Run a periodic reconciliation query.
:::

## Exercises

### Exercise 1: Database design for a messaging app

**Task:** Design the database for a chat app where users can message each other one-to-one or create group chat rooms.

**Trick:** **treat a one-to-one chat as a conversation too**, just one with exactly two members. Then you only need one message table.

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

::::deep[Solution: DDL, message and unread queries, and the reasoning]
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
::::

## Remember

- [ ] Five open questions for the "book a room" brief, and which one shapes the data design.
- [ ] An NFR with a number, a load and a check; why p95 beats the average.
- [ ] Why inventory is stored per room type × night.
- [ ] Why a booking stores a price snapshot and money is `DECIMAL`.
- [ ] Safety-net constraints: the overbooking `CHECK`, the unique idempotency key, the unique `direct_key`.
- [ ] Keeping E-Learning enrolment status consistent with per-lesson progress.

## Useful phrases for interviews

- "Before I write any code, I list the open questions and write down my assumptions."
- "Let me put a number on that: by 'fast' we mean a p95 under 300 milliseconds at 50 requests per second."
- "The key invariant here is that booked rooms never exceed total rooms for any night."
- "The booking stores a price snapshot, because rates change over time but the agreed price shouldn't."
- "I model a one-to-one chat as a conversation with exactly two members, so there's only one message table."
- "Inventory lives per room type per night, because availability differs from one night to the next."
- "Money goes into DECIMAL columns and BigDecimal in Java, never floating point."
- "Anything we deliberately leave out goes on an explicit out-of-scope list, so nobody is surprised later."
