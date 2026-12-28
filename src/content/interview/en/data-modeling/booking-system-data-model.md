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

Store inventory per room type and night, and reserve with a conditional update. The booking stores the price at booking time. Money uses `NUMERIC`, coupons go through a join table.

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

## 1. Room inventory table with one row per night

A guest who checks in on December 30 and checks out on January 2 stays three nights: the 30th, the 31st and the 1st. Each night is its own inventory row, because the 31st can be sold out while the other two still have rooms.

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date, total_rooms int, booked_rooms int,
  PRIMARY KEY (room_type_id, stay_date), CHECK (booked_rooms <= total_rooms));
```

In one transaction, run an `UPDATE` that increments `booked_rooms` for the three nights where `booked_rooms < total_rooms`. If the database reports 3 rows changed, the booking goes through; if any are missing, roll back all of them. Contention is covered in [availability and preventing double booking](https://steelreed.com/en/interview/data-modeling/homestay-booking-prevent-double-booking/).

## 2. Storing the price at booking time

The guest agreed to 1,000,000 VND and a week later the price is 1,200,000. If the invoice joins to the current price table, the amount on the old booking changes by itself.

So the booking keeps its own copy: `booking(…, total_amount, currency)` and `booking_night(booking_id, stay_date, price)`. It is split by night because weekends and holidays are usually priced differently.

## 3. Data types for money and the coupon table

With `double`, `0.1 + 0.2 == 0.3` is `false`. Use `BigDecimal` in Java and `numeric(12,2)` or a `bigint` in the smallest unit in the database, always with a `currency`.

`booking_coupon(booking_id, coupon_id, discount_amount)` stores the amount actually taken off, so editing the coupon later leaves old orders alone. Cap usage with `UPDATE ... WHERE used < max_uses`.

## Follow-up questions

- **Holding a room during payment?** Use a `HELD` status with `expires_at`; a job releases expired holds.
- **Must inventory be generated ahead?** Yes, a job creates the next few months. In return, asking what is free from A to B is very fast.
- **Trap:** Seeing the price in both the price table and the booking, then merging them for the sake of normalization, corrupts old invoices. The two numbers are two separate facts.
