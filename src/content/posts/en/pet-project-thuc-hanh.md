---
title: "Requirements analysis and data design through a hotel booking example"
description: "The brief is one sentence: users search for a hotel and book a room. We go from there to the things worth asking, scenarios you can check, a few numbers, and only then the tables, including why a single available_rooms column isn't enough."
date: 2026-11-17
area: system-design
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [requirements-analysis, bdd, non-functional-requirements, erd, schema-design]
---

> **Backend practice** series: **1. Requirements and data design** · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

:::summary
Before you open the IDE, write down what the brief leaves out and settle the answers yourself. Turn each requirement into a scenario or a number you can measure, because only those can be checked. For room booking, availability has to be stored per night, and the database has to be the last line of defence.
:::

::::sheet
### Requirements analysis steps before design
The brief is one sentence about booking hotels. List the open questions, write a testable spec, and only then design the data.

```mermaid
flowchart TD
  A["Open questions"] --> B["Scope: in and out"]
  B --> C["BDD Given/When/Then"]
  C --> D["Measurable NFRs"]
  D --> E["Data design"]
```

### Clarifying questions and scope
Each answer can change the schema. The question most often skipped is what happens when two people book the last room at once.

- Do prices change by date, and are there taxes
- How long is a room held, and are refunds allowed
- How many hotels, how many req/s, which time zone
- Write down what is out of scope to stop scope creep

### BDD acceptance criteria and non-functional requirements (NFRs)
Acceptance criteria written as **Given / When / Then** turn straight into tests. Each **NFR** needs a threshold, a load and a way to measure.

| Requirement | Verified by |
| --- | --- |
| Search p95 < 300 ms at 50 req/s | Load test |
| Never overbook | Concurrency test + constraint |
| Idempotent per key for 24h | Integration test |
| 99.9% available (~43 min/month) | Uptime monitor |

### The room_inventory table: free rooms per night
One `available_rooms` column can't tell you whether rooms are free from date A to date B. So store one row per room type per night, with that night's price.

```sql
CREATE TABLE room_inventory (
  room_type_id BIGINT, stay_date DATE,
  total_rooms INT, booked_rooms INT,
  price DECIMAL(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms
         BETWEEN 0 AND total_rooms));
```

### Booking table design mistakes and fixes
The booking table needs a status from the start and a **price snapshot** taken at booking time.

| Problem | Fix |
| --- | --- |
| No booking status | `PENDING → CONFIRMED → ...` |
| Images, amenities as a string | Own table or JSON |
| Reviews from people who never stayed | Unique `booking_id` on reviews |
| Money as `DOUBLE` | `DECIMAL` |

### Remember
- Ask first, write down assumptions, then design.
- Booking and coupon are N–M, so use a `booking_coupon` join table.
- `CHECK` is the last line of defence; MySQL enforces it from 8.0.16.
- Rules that must never break go in the database, changing ones in code.
### Interview points
- Why does a booking store the price? → So later price changes don't alter past bookings.
- Why store free rooms per night? → Free rooms differ from night to night.
- How do you rewrite "must be fast"? → Give a p95 threshold, a load and a way to measure.
### Common mistakes
- Writing NFRs like "fast and stable", which nobody can test.
- Storing money as `FLOAT/DOUBLE`, which causes rounding errors.
- Showing the room's current price on a booking already made.
::::

The pet project brief is one sentence: "users search hotels by location, number of guests and dates, view the details, then book a room". That evening you create a room type table with an `available_rooms` column that goes down by one on each booking. A week later, December bookings have used up January's rooms, and two people both booked the last room. Fixing that means changing the table, and most of the code with it.

## Clarifying booking requirements and first-version scope

**Find what the brief doesn't say, settle the answers yourself, and write down what you decide not to do.**

| Word in the brief | Question to ask |
| --- | --- |
| "Location" | A city name, or a radius around a point? |
| Price | Are weekends different? |
| "Book" | How long do you hold a room for someone who hasn't paid? |
| "Book" | What if two people press book on the last room at once? This one is skipped most often |

At work you ask whoever wrote the requirement. In a pet project you decide yourself: the first version might have no real payments, no cancellations, no other currencies. That keeps it small enough to finish.

## Writing acceptance criteria in BDD Given/When/Then

**Write a requirement as a scenario with a starting state, an action and a result, or you can't tell whether it is done.**

```gherkin
Scenario: Two people race for the last room
  Given Deluxe has exactly 1 room left on 2026-12-02
  When two requests to book 1 room arrive at the same time
  Then exactly one gets 201 and the other gets 409

Scenario: Resending the same request
  Given I booked successfully with Idempotency-Key "abc"
  When I resend exactly that request with the same key
  Then I get the original booking back, with no second booking
```

This style is called BDD. Each scenario turns directly into a test, and writing them brings out cases you hadn't thought of.

The first version only needs scenarios for the normal path, a few failures, and the places where two people compete.

## Non-functional requirements with a threshold, load and method

**Nobody can check "must be fast". A non-functional requirement needs a threshold, a load and a way to measure.**

| Part | Example for search |
| --- | --- |
| Threshold | 95% of searches answer in under 300 ms |
| Load | 50 requests per second |
| Measurement | k6 against 10,000 hotels |

The first number may be a guess. When it comes out at 900 ms you know you need an index, while the word "fast" gives you nothing to compare against.

## Designing room_inventory to store free rooms per night

**Each night has a different number of free rooms, so store one row per room type per night and let the database block overbooking.**

```sql
CREATE TABLE room_inventory (
  room_type_id BIGINT NOT NULL,
  stay_date    DATE   NOT NULL,
  total_rooms  INT    NOT NULL,
  booked_rooms INT    NOT NULL DEFAULT 0,
  price        DECIMAL(12,2) NOT NULL,                        -- price per night
  PRIMARY KEY (room_type_id, stay_date),
  CONSTRAINT chk_no_overbooking CHECK (booked_rooms BETWEEN 0 AND total_rooms)  -- MySQL 8.0.16+
);
-- booking: ... status VARCHAR(20), final_price DECIMAL(12,2), idempotency_key VARCHAR(64),
--          CONSTRAINT uk_booking_idem UNIQUE (user_id, idempotency_key)
```

| Rule | Where it lives |
| --- | --- |
| Never exceed the number of rooms | `CHECK`, which stops both race conditions and a manual UPDATE |
| Resending creates no second booking | `UNIQUE (user_id, idempotency_key)` |
| Rules that change often, such as discount codes | Code, quick to edit, with clear error messages |

MySQL before 8.0.16 accepts the `CHECK` syntax but ignores it without a warning. Try inserting a bad row to make sure.

The booking table needs three more things:

- The price at booking time, so old bookings don't change when the hotel raises its price.
- `DECIMAL` for money, since `DOUBLE` drifts after a few additions.
- A status from the start: on hold, confirmed, expired, cancelled.

[Part 2](https://steelreed.com/en/posts/pet-project-api-va-trien-khai/) writes the statement that takes rooms so that two people can't both win.

## Exercises

### Exercise 1: Design a database for a messaging app

Users message each other one to one, or create rooms for several people. The AI proposes two tables: `direct_message(sender, receiver, …)` and `group_message(group_id, …)`. How would you design it?

::::deep[Solution to Exercise 1]
Two message tables mean that every later feature, from search to deleting a message, has to be written twice. Treat a private chat as a room that has two people. That leaves three tables: `conversation`, `conversation_member(conversation_id, user_id, last_read_message_id)` and `message(conversation_id, sender_id, content, created_at)`.

Two people who press "message" on each other at the same moment could create two rooms. Prevent that with a `direct_key` column that joins the two ids, smaller first, and make it unique.

For read receipts, you only need to remember the last message each person has seen, which is `last_read_message_id`. Storing every message for every person means 100 rows per message in a room of 100.

Load older messages with `WHERE conversation_id = :c AND id < :beforeId ORDER BY id DESC LIMIT 50`. With `OFFSET`, scrolling gets slower the further up you go.
::::

### Exercise 2: Rewrite non-functional requirements to be checkable

The AI wrote: "The system must be fast, stable, secure and easy to scale". Rewrite it as requirements you can check for the booking site.

::::deep[Solution to Exercise 2]
Fast: 95% of searches under 300 ms at 50 requests per second with 10,000 hotels, measured with k6.

Stable: up 99.9% of each month, which allows about 43 minutes of downtime, monitored from outside. For a pet project on one machine, 99% is more realistic.

Secure: only the booking's owner and an admin can see it, with a test that logs in as someone else and expects an error.

Drop "easy to scale", or turn it into "adding one instance handles twice the load". The most important requirement is also missing: on no night may the booked rooms exceed the total, checked by a test where many threads book at once.
::::

## Useful phrases for interviews

- "Before I write any code, I list the open questions and write down my assumptions."
- "Let me put a number on that: by 'fast' we mean a p95 under 300 milliseconds at 50 requests per second."
- "The key invariant here is that booked rooms never exceed total rooms for any night."
- "The booking stores a price snapshot, because rates change over time but the agreed price shouldn't."
- "I model a one-to-one chat as a conversation with exactly two members, so there's only one message table."
- "Inventory lives per room type per night, because availability differs from one night to the next."
- "Money goes into DECIMAL columns and BigDecimal in Java, never floating point."
- "Anything we deliberately leave out goes on an explicit out-of-scope list, so nobody is surprised later."
