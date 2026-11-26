---
title: "How do you design a double-entry ledger for a payment or booking system?"
level: senior
access: pro
order: 180
tags: [ledger, money, data-modeling]
posts: [dat-ve-may-bay-booking-ledger-lich-su]
related: [concurrent-seat-booking-no-double-sell, optimistic-locking-version-column]
---

## Short answer

Three tables: accounts (`account`), transactions (`ledger_transaction`) and entries (`ledger_entry`). Each transaction has two or more entries with signed amounts, and the invariant is that a transaction's entries sum to zero. Entries are append-only — never updated or deleted; mistakes are fixed with reversing transactions. A balance is the sum of an account's entries. Store money as `DECIMAL`/`BigDecimal` or integer minor units, never `double`.

## Deep dive

```sql
ledger_transaction(id, type, booking_id, external_ref UNIQUE, created_at)
ledger_entry(id, transaction_id, account_id, amount NUMERIC(19,4), currency)
-- customer pays 1,000,000: +1,000,000 gateway clearing, -1,000,000 customer prepayments
```

Why not just `debit_account` and `credit_account` columns on the transaction: you can't represent multi-leg transactions (fare + fee + tax, partial refunds), and balance queries must union two columns. Separate entries allow n legs and a single balance formula.

Keeping the balance invariant: on PostgreSQL, a `DEFERRABLE INITIALLY DEFERRED` constraint trigger checks the sum is zero at commit; on MySQL, check in code and run periodic reconciliation queries. A unique `external_ref` gives idempotency for payment-gateway callbacks.

Typical accounts: gateway clearing, bank, customer prepayments (a liability), fees, revenue (recognised once the flight has flown). Store a cached balance only when measurements say you need it, because it creates a hot row that every write must lock.

On the booking side: split `booking` into `booking_direction` (outbound/return) and `booking_line` (each passenger × segment) so each row has its own price, status and refund handling. Storing `total_amount` on the booking is deliberate denormalisation: it's the amount agreed with the customer at booking time (a snapshot), must not change when fares change, and is read constantly.

## Tips & follow-ups

- Why not `double`: binary floating point can't represent 0.1 exactly and errors accumulate; use `BigDecimal` with an explicit `RoundingMode`.
- Senior angle: change history (audit) and the ledger are different things; the ledger is the source of truth for money.
- **Common misconception:** a directly updated `balance` column is enough. Without entries you can't reconcile or explain a balance.
