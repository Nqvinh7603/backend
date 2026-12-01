---
title: "How do you design payment reconciliation, and handle an IPN that arrives after the order expired?"
level: senior
access: pro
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
---

## Short answer

**Reconciliation** compares your data (payments, ledger) with the gateway's (statements, settled funds) to find mismatches; you need it because **IPNs can be lost, arrive late, or your code has bugs**. A successful IPN that arrives late is **still recorded** because the money is real: try to hold another seat, and if that fails, **refund automatically**.

```mermaid
flowchart TD
  R["Three-layer reconciliation"] -->|"near real time"| J["Query job, overdue PENDING"]
  R -->|"daily"| S["Statement FULL JOIN payments"]
  R -->|"T+1"| T["Settlement, double entry"]
  J --> A["Idempotent apply function"]
  I["IPN, even when late"] --> A
```

**3 points to say:**

1. Reconcile because **IPNs can be lost, late, or your code is buggy**; query results go through the **same idempotent apply function** as the IPN.
2. Three layers: a **query job** for stuck transactions (commit before the network call), a **daily statement match**, and **settlement reconciliation**.
3. A late successful IPN: **still record it**, hold another seat or **refund automatically**; make the **payment URL expire before the hold** so it rarely happens.

## 1. What are the three layers?

1. **Near real time**: a job takes a batch of overdue PENDING payments with `FOR UPDATE SKIP LOCKED`, updates `last_queried_at` and **commits before any network call**; calls the query API through a rate limiter; results go through **the same idempotent apply function** as IPNs.
2. **Daily**: load the statement, FULL JOIN with successful payments by **Vietnam local date** (watch time zones); classify: matched, missing on our side, missing on theirs, amount mismatch, unknown transaction; each class has a process.
3. **Settlement** (T+1, after fees and refunds): double-entry postings.

```text
Debit   Bank                     (amount received)
Debit   Gateway fee expense
Credit  Funds held by gateway
→ the "funds held by gateway" balance = what hasn't been paid out yet
```

## 2. A successful IPN arrives after the seat was sold?

- **Record the payment**, try to hold a seat in the same class at the agreed price.
- If not → `REFUND_PENDING`, **refund automatically**; notify the customer either way.
- Metrics and alerts on `REFUND_PENDING`.

## 3. How do you make that rare?

- **The payment URL expiry** (`vnp_ExpireDate`) **is shorter than the seat hold**: URL 15 minutes, seat 20 minutes, so the gateway refuses before the seat is released.
- The expiry job **doesn't release bookings with an open payment**; it asks the gateway first.

## 4. Investigating "I paid but the site said it failed"?

1. Look up `gateway_callback` by `txn_ref`: did the IPN arrive, was the signature valid, what code did we return (**97**: encoding mismatch when signing, **04**: unit mismatch)?
2. In parallel, call the **query API** for the gateway's truth.
3. Check whether the return page **asks the backend** again.

## Follow-up questions

- **What type for money?** An integer in the smallest unit (`BIGINT`) or `NUMERIC`, never `double`.
- **Fixing mistakes in the ledger?** The ledger is append-only; fix with **reversing entries**, never UPDATE.
- **Trap:** "With IPNs and retries you don't need reconciliation." Only reconciliation catches "the gateway took the money but we never recorded it".

::::deep[Operating reconciliation]
A dashboard shows **mismatches by class and by age** (how many days unresolved). Each class has an owner and an SLA, e.g. "missing on our side" resolved within 1 business day. Mismatches past their SLA raise an alert. Why commit before the network call in the query job: holding a transaction and row lock while waiting on an external API would block an incoming IPN for the same payment and drain the connection pool.
::::
