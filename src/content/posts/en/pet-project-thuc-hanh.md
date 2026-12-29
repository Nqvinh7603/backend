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

You pick a hotel booking site as your pet project. The brief is one sentence: "users search hotels by location, number of guests and dates, view the details, then book a room". It sounds clear enough, so that evening you open the IDE and create a room type table with an `available_rooms` column that goes down by one on each booking.

A week later, bookings for December have used up January's rooms as well. Then two people both manage to book the last room. Fixing the first problem means changing the table, and changing the table means changing most of the code you have written.

## Clarifying booking requirements and first-version scope

Both bugs come from things the brief doesn't mention. Read it again and underline every vague word. Is "location" a city name or a radius around a point? Are weekends priced differently? How long do you hold a room for someone who hasn't paid? And the one most often skipped: what if two people press book on the last room at the same time?

At work you ask whoever wrote the requirement. In a pet project there is nobody to ask, so you answer yourself and write it down, including the things you decide not to do. The first version might have no real payments, no cancellations and no other currencies. That "not doing" list keeps the first version small enough to finish. In an interview it also shows that you know what you left out and why.

## Writing acceptance criteria in BDD Given/When/Then

"No double bookings" is a wish. To know whether it is done, turn it into a concrete scenario with a starting state, an action and a result:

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

This Given, When, Then style is called BDD. Each scenario turns directly into a test, and writing them brings out cases you hadn't thought of. The second scenario usually only appears when somebody asks: what if the network drops and the app sends it again?

Don't write scenarios for everything. The normal path, a few failures, and the places where two people compete are enough for a first version.

## Non-functional requirements with a threshold, load and method

Then there are the requirements that aren't features, such as "search must be fast". Nobody can check whether the system meets that. It needs three more things: a threshold, a load, and a way to measure. For example: "95% of searches answer in under 300 ms at 50 requests per second, measured with k6 against 10,000 hotels".

The first number may be a guess. Guessing and then measuring is still better, because when it comes out at 900 ms you know you need an index, while the word "fast" gives you nothing to compare against.

## Designing room_inventory to store free rooms per night

With the requirements settled, design the tables. The question this one has to answer is "does this room type have space from the 2nd to the 5th?", and each night in that range has a different number of free rooms. So store one row per room type per night, and keep that night's price there too:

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

The `CHECK` line is the last line of defence. If the code has a race condition, or somebody runs an UPDATE by hand, the database still won't let the booked rooms exceed the total. MySQL before 8.0.16 accepts this syntax but ignores it without any warning, so check by trying to insert a bad row. `UNIQUE (user_id, idempotency_key)` does the same for the resend scenario.

Rules that must never break belong in the database like this. Rules that change often, such as discount codes, belong in the code, where you can edit them quickly and return a decent error message.

Look over the booking table once more. It has to store the price at booking time and not look up the current one, because if the hotel raises its price next week, old bookings mustn't change. Money is `DECIMAL`, since `DOUBLE` drifts after a few additions. And it needs a status from the start: on hold, confirmed, expired, cancelled.

[Part 2](https://steelreed.com/en/posts/pet-project-api-va-trien-khai/) writes the statement that takes rooms from this table so that two people can't both win.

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
