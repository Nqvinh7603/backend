---
title: "How do you design payment reconciliation, and handle an IPN that arrives after the order expired?"
level: senior
access: max
order: 540
subtopic: integrations
tags: [payment, reconciliation, ledger, ipn]
posts: [thanh-toan-ipn-muon-va-doi-soat, tich-hop-cong-thanh-toan-vnpay]
related: [payment-ipn-vs-return-url, distributed-scheduled-jobs-quartz-shedlock, idempotency-key-external-call-timeout]
quiz:
  question: "A 15-minute hold expired and the seat was released; 20 minutes later a successful IPN finally arrives. What is the right handling?"
  options:
    - "Ignore the IPN since the order expired; the money returns on its own"
    - "Still record it, hold another seat or refund automatically"
    - "Return an error so the gateway cancels the customer's transaction"
    - "Record it and give back the same seat even though it was sold to someone else"
  answer: 1
  why: "The customer's money is real, so a successful IPN is always recorded; then hold something else or refund automatically. Ignoring it or returning an error does not send the money back, it just leaves it stuck."
  wrong:
    - "The gateway took real money and will not refund on its own. Ignoring it leaves the customer charged with nothing."
    - "An IPN only reports what already happened. An error just makes the gateway resend it; the charge is not cancelled."
    - "That seat now belongs to someone else; giving it back double-books it. Offer another seat or refund."
---

## Short answer

**Reconciliation** compares your data with the gateway's to find mismatches, because **IPNs can be lost or late**. A late successful IPN is **still recorded**: hold another seat, or if that fails, **refund automatically**.

```mermaid
flowchart TD
  R["Three reconciliation layers"] -->|"near real time"| J["Job queries overdue PENDING"]
  R -->|"daily"| S["Statement FULL JOIN payment"]
  R -->|"T+1"| T["Settlement, double entry"]
  J --> A["Idempotent apply function"]
  I["IPN, even late"] --> A
```

**3 points to say:**

1. The customer's money is real; always record it.
2. Three layers: query, statement, settlement.
3. URL expiry shorter than the hold.

## 1. What are the three layers?

Like counting the till at closing against the sales book: if they differ, trace each transaction, don't guess.

1. **Near real time**: a job takes overdue `PENDING` payments and calls the gateway's query API; results go through the **same idempotent update function** as the IPN.
2. **Daily**: load the statement and compare with payments by Vietnam local time; classify as matched, missing on our side, missing on theirs, amount mismatch.
3. **Settlement** (T+1, money arrives after fees): record double-entry bookkeeping.

## 2. A successful IPN arrives after the seat was sold?

- Ignoring it or returning an error **does not send the money back**; it just leaves money stuck.
- **Record the payment** and try to hold a seat of the same class at the agreed price.
- If that fails, set `REFUND_PENDING`, **refund automatically**, notify the customer; alert on this status.

## 3. How do you make that case rare?

- **Payment URL expiry shorter than the hold**: URL 15 minutes, seat 20 minutes, so the gateway refuses before the seat is released.
- The expiry job **does not release** bookings with an open payment; it asks the gateway first.

## Follow-up questions

- **How do you store money?** Integers in the smallest unit (`BIGINT`) or `NUMERIC`, never `double`.
- **How do you fix a ledger mistake?** The ledger is append-only; fix it with a **reversing entry**, not an UPDATE.
- **Trap:** "With IPNs and retries we don't need reconciliation." Only reconciliation catches "the gateway took the money but we never recorded it".
