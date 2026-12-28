---
title: "Airline booking: away/return directions, a double-entry ledger and change history"
description: "A customer wants a refund for the return flight only, and the booking table has a single total. We split the booking by direction and by charge, record money in a double-entry ledger that PostgreSQL itself refuses to unbalance, and keep the history right even when a job and the payment gateway edit the same booking."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [line-items, double-entry-ledger, money-modeling, optimistic-locking, audit-history]
---

> **Airline booking database** series: [1. Flights, seats and overbooking](/en/posts/thiet-ke-database-dat-ve-may-bay) · [2. Holding seats under concurrency](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · **3. Bookings, ledger and history**

:::summary
Split a booking into a header, its flight directions and its individual charges, so that part of it can be refunded or changed. Money in and out goes into a double-entry ledger: each transaction has two or more lines that add up to 0, and the database checks this at commit. Every place that changes a booking's status has to check and bump `version` and write history in the same transaction, background jobs included.
:::

::::sheet
### A booking has three levels
Like an invoice with line items: a **header** `booking`, one `booking_direction` per leg, one `booking_line` per money item. Refunding the return leg means finding the `RETURN` direction.

```mermaid
flowchart TD
  B["booking: total, status, version"] --> D1["direction AWAY"]
  B --> D2["direction RETURN"]
  D1 --> L1["lines: fare, fee, VAT"]
  D2 --> L2["lines: fare, fee, VAT"]
  D1 --> T["ticket: one per passenger"]
```

### Storing money properly
Money is a `bigint` in the **minor unit** plus a currency code: 1,500,000 VND is `1500000`, USD is stored in cents. Never `float`/`double`.

- VAT rounded per line differs from VAT on the total: off by 1
- Settle **one** rounding rule, written in one place
- `total_amount` on the header: deliberate denormalization
- Guard the total with a CHECK and a reconciliation query

### The double-entry ledger
Each transaction has **≥ 2 entries** summing to zero (debit positive, credit negative), **append-only**; mistakes get a reversing transaction.

| Event | Entries |
| --- | --- |
| Customer pays 6,820,000 VND | Dr GATEWAY_CLEARING / Cr CUSTOMER_PREPAID |
| Payout net of 1.1% fee | Dr BANK, Dr GATEWAY_FEE / Cr GATEWAY_CLEARING |
| Flight has flown | Dr CUSTOMER_PREPAID / Cr REVENUE |

### The DB enforces balance
A CHECK only sees one row. PostgreSQL uses a **constraint trigger deferred** to COMMIT; a non-zero sum rolls back the whole transaction.

```sql
CREATE CONSTRAINT TRIGGER entry_balanced
  AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_txn_balanced();
-- MySQL: check in code + reconcile
```

### Optimistic locking and history
Many sources edit a booking (customer, IPN, job, call centre). Every write carries **`WHERE version = ?`**, then writes `booking_history` in the same transaction.

| | Optimistic locking |
| --- | --- |
| Booking | Fits: two editors at once is rare |
| Seat counter on a hot flight | Harmful: retry storm |
| Bulk UPDATE, manual script | Bypasses `@Version` and history |

### Remember
- A multi-row `entry` table, since a payout net of fees has three legs.
- Name it `ledger_transaction`, not the keyword `transaction`.
- `UNIQUE (booking_id, version)` on history adds another guard.
- One booking flow: TX1 at checkout, TX2 when the IPN says paid.
### Interview points
- Why not store money as double? → Binary, 0.1 + 0.2 ≠ 0.3, errors accumulate.
- How does optimistic locking work? → `WHERE version = ?`; 0 rows means someone wrote first.
- Why not just debit/credit columns? → Real transactions have more than two legs.
### Common mistakes
- A bulk UPDATE to `EXPIRED` that skips the version bump and history.
- Leaving ID card and passport numbers as plain text in `passenger`.
- Optimistic locking on the seat counter: retries grow quadratically.
::::

A customer buys a round trip for 6,820,000 VND and a week later asks for a refund on the return flight only. The support agent opens the booking and finds one `amount` column. Nothing says what the return leg cost or which fees were in it, so they halve the total, although the two directions rarely cost the same.

## The return leg needs its own numbers

```mermaid
erDiagram
    BOOKING ||--|{ BOOKING_DIRECTION : "1 or 2 directions"
    BOOKING_DIRECTION ||--|{ BOOKING_LINE : "fare, fees, VAT"
    BOOKING_DIRECTION ||--o{ TICKET : "one ticket per passenger"
    LEDGER_TRANSACTION ||--|{ ENTRY : "sums to 0"
```

A supermarket receipt solved this long ago: the top says who bought and the total, and each item has its own line below. A booking works the same way. `booking` holds who booked, the status and the total. `booking_direction` has one row per direction. `booking_line` has each charge for that direction: fare, fees, VAT. Refunding the return means finding the `RETURN` direction and adding up its lines.

The total on `booking` could be recomputed from the lines, but store it anyway, because it's the number you sent to the payment gateway. Add a daily reconciliation query that reports when the two disagree.

They usually disagree because of rounding. Take three lines of 333,333 VND with 10% VAT: rounding each line and adding gives 99,999, while working from the total gives 100,000. Either is fine as long as the whole system uses one of them, written in one place, and stores the rounded value in `booking_line`. Keep money as a `bigint` in the smallest unit, with a currency code. Avoid `double`, whose errors add up.

## The gateway keeps 75,020

The customer paid 6,820,000 VND, and a few days later the bank receives only 6,744,980, because the gateway took a 1.1% fee. With nothing but a `paid = true` column, nobody can explain the gap. Accountants record each movement of money as a transaction whose lines always add up to 0:

```text
PAYMENT   GATEWAY_CLEARING +6820000   CUSTOMER_PREPAID -6820000
PAYOUT    BANK             +6744980   GATEWAY_FEE        +75020   GATEWAY_CLEARING -6820000
```

`GATEWAY_CLEARING` is money the gateway is holding for you. After both transactions it is back to 0, and if it isn't, the gateway hasn't paid out in full. AI tools often suggest a tidier table, one row per transaction with `debit_account` and `credit_account` columns. That table can't record the second transaction, which has three lines.

If the number of lines is free, what guarantees that they add up to 0? A `CHECK` only sees one row. PostgreSQL has a kind of trigger that waits until `COMMIT`, when all the lines are in:

```sql
CREATE TABLE entry (
  txn_id     bigint NOT NULL REFERENCES ledger_transaction,
  account_id int    NOT NULL REFERENCES account,
  amount     bigint NOT NULL CHECK (amount <> 0)          -- debit positive, credit negative, minor units
);

CREATE FUNCTION check_txn_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT coalesce(sum(amount), 0) FROM entry WHERE txn_id = NEW.txn_id) <> 0 THEN
    RAISE EXCEPTION 'ledger transaction % is not balanced', NEW.txn_id;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER entry_balanced AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_txn_balanced();
-- a single +100 entry fails at COMMIT. Add REVOKE UPDATE, DELETE ON entry.
```

Insert a single +100 line and commit, and PostgreSQL answers `ledger transaction 1 is not balanced` and rolls the whole transaction back. This ledger only grows. A mistake is fixed by adding a reversing transaction, which is why `UPDATE` and `DELETE` are revoked. Gateways often send their payment notification (IPN) twice, so the gateway's transaction id needs a `UNIQUE` constraint to keep it from being posted twice. MySQL has no such trigger; there you check in code and run `GROUP BY txn_id HAVING sum(amount) <> 0` every day.

## Who changed the status, and when

Several parties edit a booking: the customer, the IPN, support staff, the job that expires unpaid bookings. When two of them read and then both write, the second overwrites the first. A `version` column is enough: every write carries `WHERE version = ?` and adds one, and 0 updated rows means somebody got there first. JPA does this with `@Version` and throws `ObjectOptimisticLockingFailureException`.

In the same transaction, copy a row into `booking_history`: which version, what status, who changed it. Support will open this table more often than you expect. Don't carry `version` over to the seat counter. There, hundreds of requests read the same version, one wins and all the others retry. Use a [conditional UPDATE](https://steelreed.com/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi/) for that.

One more thing sits close to the booking: passengers' documents. ID and passport numbers are personal data, protected in Vietnam by Law 91/2025/QH15 since January 1, 2026, and by GDPR in Europe. Encrypt that column with a key kept in a KMS, and mask it in logs.

## Exercises

### Exercise 1: The job that expires bookings

This job runs every minute and afterwards releases the seats of the expired bookings. The AI says it's "safe because the booking has `@Version`". In the first week, 3 bookings are `PAID` but their seats were sold to someone else, and `booking_history` has no row about any expiry. What happened, and how do you fix it?

```java
@Modifying
@Query("update Booking b set b.status = 'EXPIRED' where b.status = 'PENDING' and b.payBy < :now")
int expireOverdue(@Param("now") Instant now);
```

::::deep[Solution 1]
A hand-written `UPDATE` like this goes straight to the database, and Hibernate doesn't add `version` to it. The IPN reads the booking while it is still `PENDING`, version 1. The job changes it to `EXPIRED` and releases the seats, but the version stays 1. The IPN writes `PAID` with `WHERE version = 1`, which matches, and overwrites it. The history is empty because nobody wrote it.

```sql
UPDATE booking SET status = 'EXPIRED', version = version + 1
WHERE status = 'PENDING' AND pay_by < now()
RETURNING booking_id, version;
```

Use the returned rows to write `booking_history` in that same transaction. An IPN that arrives later now updates 0 rows. At that point the money has been taken and the booking has expired, so don't just log it and move on: post the payment to the ledger, then queue the booking for a refund or a new seat.
::::

## Useful phrases for interviews

- "A booking is a header with directions and line items, like an invoice, so each leg can be priced and refunded on its own."
- "We store money as a bigint in the currency's minor unit, together with the currency code."
- "The total on the header is deliberate denormalization: it's the amount we sent to the gateway, and a reconciliation query checks it against the lines."
- "Every money movement is a double-entry transaction whose entries sum to zero, and entries are append-only."
- "On PostgreSQL a deferred constraint trigger enforces the balance at commit; on MySQL we check it in code and reconcile daily."
- "Booking updates use optimistic locking with a version column, and the history row is written in the same transaction."
- "Bulk updates bypass @Version, so jobs bump the version themselves or history comes from a trigger."
- "I wouldn't use optimistic locking on a hot counter; under heavy contention it turns into a retry storm."
