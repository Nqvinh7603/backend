---
status: hidden
title: "How do you design a double-entry ledger for a payment or booking system?"
level: senior
access: pro
order: 460
subtopic: domain-cases
tier: extended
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
  wrong:
    - "Entries are append-only. An in-place `UPDATE` erases the trace of the old figure that auditors need."
    - "Deleting an entry loses history, and the transaction left with one side no longer sums to zero."
    - "The balance must derive from the entries. Editing `balance` alone makes it disagree with their sum, so reconciliation fails."
---

## Short answer

Three tables, **account**, **ledger_transaction**, **ledger_entry**; each transaction has at least 2 signed entries that **sum to 0**. Entries are **append-only**; mistakes get a **reversing transaction**.

```mermaid
flowchart TD
  T["ledger_transaction<br/>external_ref unique"] --> E1["entry: customer wallet -100"]
  T --> E2["entry: revenue +100"]
  E1 --> A["account"]
  E2 --> A
  T -.->|"sum = 0"| C["Balanced"]
```

**3 points to say:**

1. Every transaction balances to 0.
2. Balance = sum of entries.
3. Fix mistakes with a reversing transaction.

## 1. What is double entry?

Like moving money between two pockets: one pocket loses 100, the other gains 100, the total stays the same. Money never appears or vanishes.

```sql
ledger_transaction(id, type, external_ref UNIQUE, created_at)
ledger_entry(id, transaction_id, account_id, amount NUMERIC(19,4), currency)
-- customer pays 1,000,000:
--   +1,000,000 "funds held by payment gateway"
--   -1,000,000 "customer prepayments"   → sum = 0
```

## 2. Why never edit an entry?

- The ledger is **the audit history**: editing or deleting in place erases the trail.
- Wrong amount: write a **reversing** transaction, then the correct one.
- Enforce it with permissions: the app's user has no `UPDATE` or `DELETE`.

## 3. How do you keep it correct?

- **Sum to 0**: PostgreSQL checks at commit with a deferred constraint trigger (`DEFERRABLE`); MySQL checks in code plus a reconciliation job.
- **`external_ref` unique**: a repeated payment-gateway callback doesn't post twice.
- Money uses `NUMERIC`/`BigDecimal`, never `double`.

## Follow-up questions

- **Store a balance column?** Only when measured as needed: it creates a hot row locked on every write.
- **Audit log vs ledger?** An audit log records change history; the ledger is the source of truth for money.
- **Trap:** "Updating a `balance` column directly is enough." Without entries you can't reconcile or explain the balance.
