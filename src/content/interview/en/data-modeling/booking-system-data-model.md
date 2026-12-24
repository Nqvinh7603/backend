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
  wrong:
    - "The guest agreed to 1,000,000. Joining to the current price makes old bookings and invoices change with every price edit."
    - "Subtracting the difference needs a history of every price change, far more fragile than storing the booked price itself."
    - "A confirmed booking is an agreement; a later price rise must not apply to guests who already booked."
---

## Short answer

Store inventory per **room type × night**, decrement with a **conditional update**. A booking **keeps the price at booking time** (snapshot). Money uses **`NUMERIC`**; coupons are N–M via a **join table**.

```mermaid
flowchart TD
  RT["room_type"] --> INV["room_inventory<br/>room type × night"]
  B["booking<br/>price snapshot"] -->|"decrement each night"| INV
  B --> BC["booking_coupon<br/>discount amount"]
  CP["coupon"] --> BC
```

**3 points to say:**

1. Inventory is counted per night.
2. A booking keeps its booking-time price.
3. Money never uses `double`.

## 1. How is room inventory stored?

Like a meeting-room schedule: each cell is one room on one day, and you check each cell, not just "how many rooms are left".

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date, total_rooms int, booked_rooms int,
  PRIMARY KEY (room_type_id, stay_date), CHECK (booked_rooms <= total_rooms));
```

Booking increments `booked_rooms` per night with `UPDATE ... WHERE booked_rooms < total_rooms`. For preventing double booking see [availability and preventing double booking](https://steelreed.com/en/interview/data-modeling/homestay-booking-prevent-double-booking/).

## 2. Why does a booking store its own price?

- The booking-time price is **historical fact**: the guest pays exactly that.
- Joining to the current price table changes old invoices whenever the hotel edits prices.
- Tables: `booking(…, total_amount, currency)` and `booking_night(booking_id, stay_date, price)`.

## 3. How are money and coupons stored?

- `0.1 + 0.2 == 0.3` is false with `double`. Java uses **`BigDecimal`**, the DB `numeric(12,2)` or a `bigint` in the smallest unit, always with a `currency`.
- Coupons: `booking_coupon(booking_id, coupon_id, discount_amount)`, storing **the actual discount applied**.
- Cap usage with `UPDATE ... WHERE used < max_uses`.

## Follow-up questions

- **Holding a room during payment?** A `HELD` status with `expires_at`; a job releases expired holds.
- **Must inventory be generated ahead?** Yes, a job pre-creates the next few months; in return "available from A to B" is very fast.
- **Trap:** "Maximum normalization is always right." A price snapshot is deliberate denormalization to keep historical fact.
