---
title: "Airline booking: away/return directions, a double-entry ledger and change history"
description: "Airline case study, part 3: splitting a booking into directions and money lines, storing money properly, tickets and passengers, a double-entry ledger with a balance constraint in PostgreSQL, optimistic locking with a version column and a booking_history table, and other ways to keep history."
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
```mermaid
erDiagram
    BOOKING ||--|{ BOOKING_DIRECTION : "1 or 2 directions"
    BOOKING_DIRECTION ||--|{ BOOKING_LINE : "fare, fees, VAT"
    BOOKING_DIRECTION ||--o{ TICKET : "one ticket per passenger"
    LEDGER_TRANSACTION ||--|{ ENTRY : "sums to 0"
```

- Booking = header + directions (`booking_direction`) + money lines (`booking_line`), like an invoice with line items.
- Money is a `bigint` in minor units plus a currency code; the VAT rounding rule lives in **one** place.
- Ledger: every transaction has ≥ 2 entries summing to 0, append-only; a deferred constraint trigger enforces it at COMMIT.
- Optimistic locking: `UPDATE ... WHERE version = ?` plus a history row in the same transaction; bulk UPDATEs bypass `@Version`.
- Optimistic locking suits bookings, not seat counters (retry storms).

**Read on if:** you're designing an order table with several parts, a money ledger, or change history for an entity several parties edit.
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

## 1. The problem

Version 1 crammed everything into one `booking` table with an `amount`. Refunding just the return flight was impossible; daily reconciliation was off by one dong because VAT was rounded two ways; an IPN marked a booking `PAID`, then the expiry job overwrote it with `EXPIRED`, cancelling a paid ticket.

## 2. Key idea

Split the booking into three levels: the **header** (who booked, status, the total fixed at checkout, `version`), **booking_direction** (one row per direction), **booking_line** (fare, fees, VAT). The header total is deliberate denormalization: the number sent to the gateway, watched by a reconciliation query.

Money goes through a **double-entry ledger**: every transaction has at least two **entries** (debits positive, credits negative) summing to 0, never updated or deleted; mistakes get a reversing transaction.

| Event | Entries |
| --- | --- |
| Customer pays 6,820,000 VND via the gateway | Debit `GATEWAY_CLEARING` / Credit `CUSTOMER_PREPAID` |
| Gateway pays out minus a 1.1% fee | Debit `BANK` 6,744,980, Debit `GATEWAY_FEE` 75,020 / Credit `GATEWAY_CLEARING` 6,820,000 |
| Refund of the return leg, 3,410,000 VND | Debit `CUSTOMER_PREPAID` / Credit `GATEWAY_CLEARING` |

### 2.1 What prevents lost updates?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Optimistic locking (`version`) | bookings: a few parties occasionally edit at once | seat counters: hundreds of requests read the same version |
| Conditional UPDATE (`booked + q <= limit`) | counters, stock | you need to know who changed what |
| History table written in the same transaction | history for support and reconciliation | you only need "last modified by" |

## 3. In SQL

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

A CHECK sees one row; a deferred trigger runs at COMMIT, once every entry is inserted. MySQL lacks it, so reconcile with `GROUP BY txn_id HAVING sum(amount) <> 0`. In JPA, `@Version` adds `AND version = ?` and increments it; conflicts throw `ObjectOptimisticLockingFailureException`.

::::deep[VAT rounding, tickets and passenger data]
- **VAT**: 10% on three lines of 333,333 VND is 99,999 when rounded per line and 100,000 on the total. Pick one rule in one place and store the rounded values in `booking_line`.
- **Tickets** repeat `flight_id` on purpose, so a partial unique index `(flight_id, seat_code) WHERE status <> 'VOID'` stops one seat being sold twice when the seat-holding code has a bug.
- **Passengers** are travelers, not accounts; ID and passport numbers are personal data you must protect (Vietnam's Personal Data Protection Law No. 91/2025/QH15, in force since 1 January 2026; GDPR): encrypt the columns with a KMS key, mask them in logs.
- A booking takes two transactions: TX1 at checkout (booking, seat hold, history v1); TX2 when the IPN confirms payment (version+1 `PAID`, seats `BOOKED`, ledger). Ticket issuance and email go through an outbox.
::::

## 4. Working with AI

**Hand to AI:** DDL from the ERD, sample data for refund cases, a header-versus-lines reconciliation query, version-conflict tests.

**Check yourself in AI-written code:**

- [ ] Money is a `bigint` in minor units with a `currency`, not `float`, `double` or unbounded `numeric`.
- [ ] Every ledger posting has at least two entries summing to 0, and the DB enforces it.
- [ ] `entry` has no UPDATE or DELETE path; corrections are reversing transactions.
- [ ] Every path that changes booking status (jobs and scripts included) bumps `version` and writes history.
- [ ] Each gateway transaction is posted once (`external_ref` UNIQUE).

## 5. Exercises

### Exercise 1: Review a booking expiry job

The AI wrote a job that runs every minute and says "safe because the booking has `@Version`". In the first week, 3 paying customers had tickets `EXPIRED`, and `booking_history` has no rows for any expiry. Find the bug and fix it.

```java
@Modifying
@Query("update Booking b set b.status = 'EXPIRED' where b.status = 'PENDING' and b.payBy < :now")
int expireOverdue(@Param("now") Instant now);
```

::::deep[Solution 1]
- A JPQL bulk UPDATE bypasses the persistence context: **no** `AND version = ?`, **no** version bump, no history. The IPN reads version 1, the job sets `EXPIRED` leaving version at 1, and the IPN's `PAID` write succeeds on top, or the reverse depending on order.
- Fix: `UPDATE booking SET status = 'EXPIRED', version = version + 1 WHERE status = 'PENDING' AND pay_by < now() RETURNING booking_id, version`, then write `booking_history` for each returned row in the same transaction. Or use a DB trigger that records history for every UPDATE.
- An IPN arriving after `EXPIRED` with money already taken must not be ignored: post it to the ledger and queue a refund or manual handling.
::::

### Exercise 2: Choose a ledger schema

The AI proposes `ledger(txn_id, debit_account, credit_account, amount)`, one row per transaction, "simpler than an entry table". Choose between that and the `entry` table, and explain.

::::deep[Solution 2]
Pick the **`entry` table**. A gateway payout minus fees has **three** legs (bank, fee, gateway); a two-column row can't express it, so you'd split it into two fake transactions and lose the link. With `entry`, any number of legs works and the "sums to 0" rule is enforced in the DB.

The two-column table only works when every transaction has exactly two legs and there are no fees, splits or partial refunds; real payment systems almost never look like that.
::::

## Summary

- A three-level booking: header, directions, money lines; the header total is reconciled.
- Money is a `bigint` in minor units; VAT rounding in one place.
- Ledger: ≥ 2 entries summing to 0, append-only; the DB enforces it at COMMIT.
- Optimistic locking plus history in the same transaction; bulk UPDATEs must bump the version themselves.
- Seat counters use conditional UPDATEs, not optimistic locking.

Further reading: [Holding seats under concurrent booking](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

## Useful phrases for interviews

- "A booking is a header with directions and line items, like an invoice, so each leg can be priced and refunded on its own."
- "We store money as a bigint in the currency's minor unit, together with the currency code."
- "The total on the header is deliberate denormalization: it's the amount we sent to the gateway, and a reconciliation query checks it against the lines."
- "Every money movement is a double-entry transaction whose entries sum to zero, and entries are append-only."
- "On PostgreSQL a deferred constraint trigger enforces the balance at commit; on MySQL we check it in code and reconcile daily."
- "Booking updates use optimistic locking with a version column, and the history row is written in the same transaction."
- "Bulk updates bypass @Version, so jobs bump the version themselves or history comes from a trigger."
- "I wouldn't use optimistic locking on a hot counter; under heavy contention it turns into a retry storm."
