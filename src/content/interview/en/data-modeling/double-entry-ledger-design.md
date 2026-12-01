---
title: "How do you design a double-entry ledger for a payment or booking system?"
level: senior
access: pro
order: 460
subtopic: domain-cases
tags: [ledger, money, data-modeling]
posts: [dat-ve-may-bay-booking-ledger-lich-su]
related: [concurrent-seat-booking-no-double-sell, optimistic-locking-version-column]
quiz:
  question: "A ledger entry was recorded with the wrong amount. What is the correct fix?"
  options:
    - "`UPDATE` the amount of that entry to the right value"
    - "`DELETE` the wrong entry and recompute the balance column"
    - "Edit the account's `balance` column and leave the entries alone"
    - "Post a reversing transaction, then post the correct one"
  answer: 3
  why: "Entries are append-only to keep the audit trail; mistakes are fixed with a reversing transaction. Editing or deleting in place erases history and can break the sum-to-zero invariant."
---

## Short answer

Three tables **account**, **ledger_transaction**, **ledger_entry**; each transaction has ≥ 2 signed entries with the invariant **sum = 0**. Entries are **append-only**; mistakes are fixed with a **reversing transaction**.

```mermaid
flowchart TD
  T["ledger_transaction<br/>external_ref unique"] --> E1["entry: customer wallet -100"]
  T --> E2["entry: revenue +100"]
  E1 --> A["account"]
  E2 --> A
  T -.->|"sum = 0"| C["Balanced"]
```

**3 points to say:**

1. Every transaction **balances to 0**; entries are **append-only**, errors fixed by a **reversing transaction**.
2. **Balance = sum of entries** for the account.
3. Money in **`DECIMAL`/integers**, never `double`; **unique `external_ref`** for idempotency.

## 1. What does the schema look like?

```sql
ledger_transaction(id, type, booking_id, external_ref UNIQUE, created_at)
ledger_entry(id, transaction_id, account_id, amount NUMERIC(19,4), currency)
-- customer pays 1,000,000:
--   +1,000,000 on "held by payment gateway"
--   -1,000,000 on "customer prepayments"         → sum = 0
```

## 2. Why not two debit/credit columns on the transaction?

- They can't express **multi-leg** transactions: fare + fee + tax, partial refunds.
- Balances need a **union over two columns**.

Separate entries allow n legs and **a single balance formula**.

## 3. How do you enforce the balance invariant?

- **PostgreSQL**: a `DEFERRABLE INITIALLY DEFERRED` constraint trigger checks the sum is 0 at commit.
- **MySQL**: check in code, plus a periodic reconciliation query.
- **Unique `external_ref`**: idempotency for payment-gateway callbacks; a repeated callback isn't recorded twice.

## 4. How are accounts and balances organized?

- **Typical accounts**: held by gateway, bank, customer prepayments (a liability), fees, revenue (recognized once the flight happens).
- **Stored balances** only when measurements say so: they create a **hot row** locked on every write.

## Follow-up questions

- **Why not `double`?** Binary can't represent 0.1 exactly and errors accumulate; use `BigDecimal` with an explicit `RoundingMode`.
- **Audit log vs ledger?** The audit log records change history; the ledger is the source of truth for money.
- **How should a booking be split?** See the fold.
- **Trap:** "Updating a `balance` column directly is enough." Without entries you can't reconcile or explain the balance.

::::deep[The booking model alongside the ledger]
Split `booking` into `booking_direction` (outbound/return) and `booking_line` (each passenger × segment), so every line has its own price, status and refund. Storing `total_amount` on the booking is **deliberate denormalization**: it is the amount agreed with the customer at booking time (a snapshot), must not change when the fare table changes, and is read very often.
::::
