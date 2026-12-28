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

Three tables: `account`, `ledger_transaction`, `ledger_entry`. Every transaction has at least two signed entries that add up to 0. Entries are added, never edited.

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

## 1. Every transaction writes at least two entries that sum to 0

A customer prepays 1,000,000 through a payment gateway. The gateway is holding that money for you, and you owe the customer the service. The ledger records both sides in one transaction:

```sql
ledger_transaction(id, type, external_ref UNIQUE, created_at)
ledger_entry(id, transaction_id, account_id, amount NUMERIC(19,4), currency)
-- customer pays 1,000,000:
--   +1,000,000 "funds held by payment gateway"
--   -1,000,000 "customer prepayments"   → sum = 0
```

If the sum isn't 0, one side is missing or wrong.

## 2. Correct a wrong entry with a reversing transaction

Say the transaction above should have been 900,000. You post a reversal with −1,000,000 and +1,000,000 that cancels the wrong one, then post a new transaction for 900,000. An auditor can see all three.

An in-place `UPDATE` or `DELETE` would erase that trail, so the app's user gets neither permission on the entry table.

## 3. The database checks the zero sum and blocks repeated callbacks

PostgreSQL checks the sum at commit with a constraint trigger declared `DEFERRABLE INITIALLY DEFERRED`, because halfway through the transaction only one side is written and the sum can't be 0 yet. MySQL can't defer the check like that, so do it in code and add a reconciliation job.

A payment gateway may send the same callback several times. With `external_ref` unique, the second one is rejected and the money isn't posted twice. Store amounts as `NUMERIC` and `BigDecimal`; `double` has rounding errors.

## Follow-up questions

- **Should you store a balance column?** Only when you've measured that summing entries is too slow. It creates a hot row that every write has to lock.
- **How does an audit log differ from a ledger?** An audit log records who changed what; the ledger is the source of truth for money.
- **Trap:** Keeping only a `balance` column and adding to it directly. When a customer asks why their balance is off by 50,000, you have no data to answer with.
