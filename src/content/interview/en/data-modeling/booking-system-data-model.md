---
title: "Design the data model for a booking system: nightly inventory, locked-in prices, money and coupons?"
level: mid
access: pro
order: 440
subtopic: domain-cases
tags: [pet-project, data-model, booking]
posts: [pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, pet-project-end-to-end-wallet, homestay-booking-prevent-double-booking, concurrent-seat-booking-no-double-sell]
quiz:
  question: "A guest books a room at 1,000,000 VND; a week later the hotel raises the price to 1,200,000. Which price should the booking show, and how is it stored?"
  options:
    - "1,200,000: join to the current price table so data is always fresh"
    - "1,000,000, recomputed from the current price minus the difference"
    - "1,200,000, with a trigger updating every booking when prices change"
    - "1,000,000: the booking stores a snapshot of the price at booking time on its row"
  answer: 3
  why: "The price at booking time is a historical fact of the booking and must be snapshotted. Joining to the current price makes old invoices change whenever the hotel edits prices."
---

## Short answer

Inventory is stored per **room type × night**, decremented with a **conditional update**; a booking **stores the price at booking time** (snapshot); money uses **`NUMERIC`** or an integer; N–M coupons go through a **join table**.

```mermaid
flowchart TD
  RT["room_type"] --> INV["room_inventory<br/>room type × night"]
  B["booking<br/>price snapshot"] -->|"decrement each night"| INV
  B --> BC["booking_coupon<br/>discount amount"]
  CP["coupon"] --> BC
```

**3 points to say:**

1. **Inventory per room type × night**, decremented with a conditional update `booked_rooms < total_rooms` plus a `CHECK`.
2. A booking **snapshots the price** at booking time instead of joining to the current price.
3. Money: **`NUMERIC`/`BigDecimal`** or an integer with a currency; N–M via a **join table** storing the actual discount.

## 1. How do you store room inventory?

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date,
  total_rooms int, booked_rooms int, price numeric(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms <= total_rooms));
```

- A single `available_rooms` column can't answer "**is there a room from A to B?**".
- The cost: a **job that pre-generates** inventory for the coming months.
- A booking bumps `booked_rooms` for each night with a conditional update `booked_rooms < total_rooms`; for preventing double booking see [availability and double booking](/en/interview/data-modeling/homestay-booking-prevent-double-booking/) and [never selling a seat twice](/en/interview/transactions/concurrent-seat-booking-no-double-sell/).

## 2. Why does a booking store its own price?

- A booking is **a closed transaction**: the guest pays exactly what was agreed.
- Invoices, refunds and reconciliation rely on that number, not today's price list.
- Tables: `booking(id, …, total_amount, currency)` and `booking_night(booking_id, stay_date, price)`.

## 3. What type do you use for money?

```java
0.1 + 0.2 == 0.3;  // false with double
```

- Java: **`BigDecimal`** with an explicit `RoundingMode`.
- DB: `numeric(12,2)` or a `bigint` in the smallest unit.
- Always store a **`currency`** alongside.

## 4. How do you model N–M coupons?

- `booking_coupon(booking_id, coupon_id, discount_amount, PRIMARY KEY (booking_id, coupon_id))`.
- Store **the discount actually applied**.
- Cap usage with a conditional update `used < max_uses`.

## Follow-up questions

- **Holding a room during payment?** A `HELD` status with `expires_at`, and a job releases expired holds.
- **Trap:** "Maximum normalisation is always right." The price snapshot is deliberate denormalisation to keep historical truth.

::::deep[Table size, and reference vs transactional data]
10,000 hotels × a few room types × 365 nights ≈ tens of millions of rows per year, fine with the composite key `(room_type_id, stay_date)`. Separate two kinds of data: **reference** (the price list, which can change anytime) and **transactional** (an immutable snapshot of what was agreed). Joining bookings to the current price list would change old invoices whenever prices change.
::::
