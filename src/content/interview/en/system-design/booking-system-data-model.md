---
title: "Design the data model for a booking system: nightly inventory, locked-in prices, money and coupons?"
level: mid
access: pro
order: 260
tags: [pet-project, data-model, booking]
posts: [pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, pet-project-end-to-end-wallet]
---

## Short answer

Store inventory per room type × night (`room_inventory(room_type_id, stay_date, total_rooms, booked_rooms)`) because availability differs each night; a booking decrements each night with a conditional update. A booking stores the price at booking time instead of joining to the current price, because a booking is a settled transaction. Money uses `DECIMAL`/`NUMERIC` (or integer minor units), never `float`/`double`. The N–M booking–coupon relationship is a join table.

## Deep dive

```sql
CREATE TABLE room_inventory (
  room_type_id bigint, stay_date date,
  total_rooms int, booked_rooms int, price numeric(12,2),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (booked_rooms <= total_rooms)
);
-- hold a room for 3 nights: must update exactly 3 rows, otherwise roll back
UPDATE room_inventory SET booked_rooms = booked_rooms + 1
WHERE room_type_id = ? AND stay_date >= ? AND stay_date < ?
  AND booked_rooms < total_rooms;
```

A single `available_rooms` column can't answer "is there a room from date A to B", and this month's booking would consume another month's room. The cost is a job that pre-generates inventory for the coming months; the table is about 10,000 hotels × a few room types × 365 nights ≈ tens of millions of rows, fine with a composite primary key.

**Locked-in price:** `booking(id, ..., total_amount, currency)` and `booking_night(booking_id, stay_date, price)`. The guest pays exactly what was quoted; invoices, refunds and reconciliation rely on that number.

**Money:** `0.1 + 0.2 != 0.3` with `double`; use `BigDecimal` in Java with an explicit `RoundingMode`, `numeric(12,2)` or `bigint` minor units in the DB, always with a `currency`.

**Coupons N–M:** `booking_coupon(booking_id, coupon_id, discount_amount, PRIMARY KEY (booking_id, coupon_id))`, storing the discount actually applied. Cap coupon usage with a conditional update `used < max_uses`.

## Tips & follow-ups

- Follow-up: "Two people book the last room at the same time?" A conditional update + `CHECK` is enough; no distributed lock needed.
- Temporary holds during payment: a `HELD` status with `expires_at`, and a job releases expired holds.
- Senior signal: distinguish reference data (price lists) from transactional data (immutable snapshots).
- **Common misconception:** full normalisation is always right. A price snapshot is deliberate denormalisation that preserves historical truth.
