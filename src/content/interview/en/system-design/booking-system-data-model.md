---
title: "Design the data model for a booking system: nightly inventory, locked-in prices, money and coupons?"
level: mid
access: pro
order: 610
subtopic: money-booking
tags: [pet-project, data-model, booking]
posts: [pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, pet-project-end-to-end-wallet]
---

## Short answer

Store inventory per **room type × night**, because availability differs each night; a booking decrements each night with a **conditional update**. A booking **keeps the price at booking time** (a snapshot) instead of joining to the current price. Money uses **`NUMERIC`** or an integer in the smallest unit, never `double`. Booking–coupon N–M uses **a join table**.

## 1. How do you store room inventory?

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date,
  total_rooms int, booked_rooms int, price numeric(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms <= total_rooms));
-- hold a room for 3 nights: must update exactly 3 rows, else roll back
UPDATE room_inventory SET booked_rooms = booked_rooms + 1
WHERE room_type_id = ? AND stay_date >= ? AND stay_date < ?
  AND booked_rooms < total_rooms;
```

- A single `available_rooms` column can't answer "**is there a room from A to B?**".
- The cost: a **job that pre-generates** inventory for the coming months.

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

## Summary

- Inventory per room type × night, decremented by conditional update + `CHECK`.
- Bookings snapshot the price at booking time.
- Money: `NUMERIC`/`BigDecimal` or integers, with currency.
- N–M via a join table, storing the actual discount.

## Follow-up questions

- **Two people book the last room at once?** The conditional update + `CHECK` is enough; no distributed lock needed.
- **Holding a room during payment?** A `HELD` status with `expires_at`, and a job releases expired holds.
- **Trap:** "Maximum normalisation is always right." The price snapshot is deliberate denormalisation to keep historical truth.

::::deep[Table size, and reference vs transactional data]
10,000 hotels × a few room types × 365 nights ≈ tens of millions of rows per year, fine with the composite key `(room_type_id, stay_date)`. Separate two kinds of data: **reference** (the price list, which can change anytime) and **transactional** (an immutable snapshot of what was agreed). Joining bookings to the current price list would change old invoices whenever prices change.
::::
