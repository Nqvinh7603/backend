---
title: "How do you design payment reconciliation, and handle an IPN that arrives after the order expired?"
level: senior
access: pro
order: 220
tags: [payment, reconciliation, ledger, ipn]
posts: [thanh-toan-ipn-muon-va-doi-soat, tich-hop-cong-thanh-toan-vnpay]
related: [payment-ipn-vs-return-url, distributed-scheduled-jobs-quartz-shedlock, idempotency-key-external-call-timeout]
---

## Short answer

Reconciliation compares your data (payments, ledger) with the gateway's (statements, settlements) to find mismatches; you need it because IPNs can be lost, late, or mishandled by buggy code. Design it in two rhythms: a near-real-time job that queries stuck transactions, and a daily statement comparison, followed by settlement reconciliation. A late successful IPN is still recorded because the money is real; try to hold an alternative, otherwise refund automatically, and design so this case is rare.

## Deep dive

### Three layers

1. **Near real time**: a job takes a batch of overdue PENDING payments with `FOR UPDATE SKIP LOCKED`, updates `last_queried_at` and commits before any network call; it calls the query API through a rate limiter; results go through the same idempotent apply function as IPNs.
2. **Daily**: load the statement, FULL JOIN with successful payments by Vietnam local date (mind time zones), classify: matched, missing on our side, missing on theirs, amount mismatch, unknown transaction; each class has a procedure.
3. **Settlement** (T+1, after fees and refunds): post a double-entry journal: debit bank for the net received, debit gateway fee expense, credit the gateway-held funds account. The held-funds balance must equal what hasn't been paid out yet.

### A successful IPN arrives after the seat was sold

Record the payment, try to hold a seat of the same class at the locked price; if that fails, move to `REFUND_PENDING` and refund automatically; notify the customer either way; alert on the `REFUND_PENDING` count. Make it rare:
- The payment URL expiry (`vnp_ExpireDate`) is shorter than the hold (URL 15 minutes, seat 20), so the gateway refuses payment before the seat is released.
- The expiry job never releases a booking with an open payment; it queries the gateway first.

### Investigating "I paid but the site says it failed"

Look up `gateway_callback` by txn_ref: did the IPN arrive, was the signature valid, what code did we return (97: encoding mismatch when signing, 04: unit mismatch). In parallel call the query API for the gateway's truth; finally check whether the return page re-asks the backend.

## Tips & follow-ups

- Follow-up: "How do you store money?" → integer minor units (`BIGINT`) or `NUMERIC`, never `double`.
- Senior angle: the ledger is append-only; fix mistakes with reversing entries, never UPDATE.
- Reconciliation needs a dashboard of mismatches by type and age; mismatches not resolved within SLA raise alerts.
- **Common misconception:** with IPN and retries you don't need reconciliation. Only reconciliation catches "the gateway took the money and we never recorded it".
