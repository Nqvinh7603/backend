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

Reconciliation compares your data with the gateway's, because IPNs can be lost or late. A successful IPN that arrives late is still recorded; then you hold another seat or refund automatically.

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

## 1. Three layers of payment reconciliation

The first layer covers payments still `PENDING` after their URL expired. The customer gave up or the IPN got lost; only the gateway knows. A recurring job picks up such payments, calls the gateway's query API and passes the result to the same update function the IPN uses. That function is idempotent, so if the job and the IPN land together it still records once.

The second layer runs daily: load the gateway's statement and `FULL JOIN` it with the payment table by Vietnam local date, which exposes rows missing on either side and amounts that differ. The third is settlement at T+1, when the money arrives minus fees and is booked as double entry.

## 2. Handling a late IPN when the seat is sold

Ignoring the IPN or returning an error won't send the customer's money back. Handle it in this order:

1. Record the payment.
2. Try to hold another seat of the same class at the agreed price.
3. If none is left, set `REFUND_PENDING`, refund automatically and tell the customer.

Put an alert on orders that stay in `REFUND_PENDING`.

## 3. Make the payment URL expire before the seat hold

With a 15-minute URL and a 20-minute hold, the gateway refuses payment before the seat is released. The job that releases seats should also ask the gateway first when a booking has an open payment. With both in place the case in section 2 becomes rare, but you still need the code for it.

## Follow-up questions

- **How do you store money?** Integers in the smallest unit (`BIGINT`) or `NUMERIC`; `double` gets fractions wrong.
- **How do you fix a ledger mistake?** Add a reversing entry; never UPDATE the old row.
- **Trap:** Without reconciliation, money the gateway took but you never recorded goes unnoticed until the customer calls.
