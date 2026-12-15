---
title: "Payments after the integration: late IPNs, reconciliation and a failure-mode table"
description: "The operations side of integrating a VNPay-style gateway: a case study of a successful IPN arriving after inventory was released, the transaction-query job, reconciling the gateway statement with the database and the ledger, BDD-style sandbox testing, and a complete failure-mode table."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [payment-reconciliation, late-ipn, payment-testing, failure-modes, vnpay]
---

> **Payment gateway integration** series: [1. Redirect, signatures and IPN](/en/posts/tich-hop-cong-thanh-toan-vnpay) · **2. Late IPNs, reconciliation and failure modes**

An integration that "works" still meets IPNs that arrive late, IPNs that never arrive, and numbers that disagree with the gateway. This post handles the late IPN, designs reconciliation, and tests every failure mode. Read first: [part 1](/en/posts/tich-hop-cong-thanh-toan-vnpay), and [the booking and ledger post](/en/posts/dat-ve-may-bay-booking-ledger-lich-su) for the ledger.

:::summary
```mermaid
flowchart TD
  A["IPN from the gateway"] --> C["idempotent apply"]
  B["Periodic querydr job"] --> C
  C --> D["Record SUCCEEDED"]
  D --> E{"Booking still valid?"}
  E -- "yes" --> F["PAID"]
  E -- "no" --> G["Keep the seat or REFUND_PENDING"]
  H["Daily reconciliation"] -.-> D
```

- A successful **IPN** that arrives late is still real money: always record `SUCCEEDED`, then keep the seat or move to `REFUND_PENDING`.
- Make it rare: a 15-minute URL expiry, a 20-minute hold; never release a booking with an open payment.
- IPN is the main path, the `querydr` job is the safety net; both go through the same **idempotent** `apply`.
- Daily **reconciliation**: `FULL JOIN` the statement with payments into 5 outcomes; `OURS_ONLY` is the worst.
- Common trap: cutting the reconciliation day in UTC while the statement uses Vietnam time (+07).

**Read on if:** you have wired up a payment gateway and are about to go to production.
:::

::::sheet
### An IPN after seat release
The customer is charged at minute 16; the job released the seat at minute 15. A successful **IPN** (the gateway's result notification) arriving late is still **real money**: never ignore it.

```mermaid
flowchart TD
  A["Late successful IPN"] --> B["Record SUCCEEDED"]
  B --> C{"Same-class seat left?"}
  C -->|"Yes"| D["Re-hold it, booking PAID"]
  C -->|"No"| E["REFUND_PENDING, refund"]
```

### Make it rare
Set the time windows so this case is rare, then handle it correctly when it still happens.

- URL expiry shorter than the hold: 15 vs 20 minutes
- The expiry job does **not** release bookings with a `PENDING` payment
- Ask the gateway before releasing
- A 5-minute buffer for a slow gateway

### IPN and transaction queries
**The IPN is the main path**, a query job (`querydr`) is the safety net: it asks only about overdue payments with no result. Both feed the same **idempotent `apply`**, so duplicates are harmless.

| Option | Trade-off |
| --- | --- |
| Wait for the IPN only | Cheap, but IPNs can be lost |
| Poll the gateway only | Reliable, costly, rate-limited |
| IPN + queries | Balanced, needs idempotent `apply` |

### Daily reconciliation
Load the gateway's statement and `FULL JOIN` it with that day's successful payments **in Vietnam time**, to spot gaps on both sides.

| Result | Meaning |
| --- | --- |
| `NOT_PAID_HERE` | Gateway charged, we're still `PENDING` |
| `UNKNOWN_TO_US` | Gateway has a payment we never created |
| `OURS_ONLY` | We recorded success, the gateway didn't |
| `AMOUNT_MISMATCH` | Amounts differ |

### Testing without the sandbox
The sandbox is for manual trials. CI **signs IPNs itself** with a test key, calls the endpoint directly, one BDD scenario per failure mode on Testcontainers PostgreSQL.

- IPN twice: no row changes, respond `02`
- Bad signature: respond `97`, store the callback
- Booking already expired: `REFUND_PENDING`
- Two concurrent IPNs: exactly one state change

### Remember
- Late successful IPN: record the money, then re-hold or refund.
- Conditional updates arbitrate; a unique constraint is the last net.
- `OURS_ONLY` is the worst: tickets issued without payment.
- IPNs need a public URL: use a tunnel or staging.
### Interview points
- Why reconcile if you have IPNs? → IPNs can be lost, duplicated or wrong.
- Why must the URL expire before the hold? → No payment after the seat is released.
- Test payments without the sandbox how? → Sign IPNs yourself with a test key.
### Common mistakes
- Cutting reconciliation days in UTC while statements use Vietnam time (+07).
- Ignoring a late IPN because the booking is `EXPIRED`: the customer loses money.
- An expiry job releasing seats without knowing a payment is in flight.
::::

## 1. The problem

Seats are held for 15 minutes. A customer opens the gateway at minute 13 and is charged at minute 16, but the job released the seat at minute 15 to someone else. The IPN arrives, the handler sees an `EXPIRED` booking and ignores it: **the customer loses 3,000,000 VND** and nobody knows.

## 2. Key idea

The IPN is the bank's letter; the query job is phoning when the letter hasn't come; reconciliation is comparing your books with the statement at day's end.

| Layer against late IPNs | What it does |
| --- | --- |
| 1. Prevent it | `vnp_ExpireDate` 15 minutes, hold 20 minutes; the expiry job skips bookings with a `PENDING` payment |
| 2. Ask before releasing | release only once the gateway confirms it's unpaid |
| 3. The late IPN still arrives | record `SUCCEEDED`; same-class seat available → `PAID`, otherwise `REFUND_PENDING` |

Add a metric "successful IPNs for expired bookings": anything above 0 means the time windows are wrong. Engineers make it **rare** and **never silent**.

### 2.1 What does reconciliation produce?

| Outcome | Meaning | Action |
| --- | --- | --- |
| `MATCHED` | matches | nothing |
| `NOT_PAID_HERE` | the gateway collected, we still have `PENDING`/`EXPIRED` | run `apply` with statement data, investigate |
| `UNKNOWN_TO_US` | the gateway has a transaction we didn't create | alarm: wrong merchant, leaked key |
| `OURS_ONLY` | we recorded success, the gateway has nothing | worst: tickets may have shipped unpaid |
| `AMOUNT_MISMATCH` | amounts differ | lock the order, investigate |

### 2.2 Wait for IPNs or ask the gateway?

Both. IPNs can vanish (endpoint down, wrong URL after a domain change), so a job asks the gateway about overdue payments. Duplicates are harmless because both go through the same `apply`.

## 3. In Java

```java
@Scheduled(fixedDelay = 60_000)
void reconcilePending() {
    List<Payment> batch = tx.execute(s -> payments.lockStale(50));  // FOR UPDATE SKIP LOCKED, set last_queried_at
    for (Payment p : batch) {                                     // network calls AFTER commit, no locks held
        rateLimiter.acquire();                                    // respect the gateway's quota
        gateway.queryDr(p.txnRef()).ifPresent(paymentService::apply);
    }
}

@Transactional
public void apply(GatewayResult r) {
    int n = payments.markResult(r.txnRef(), r.status());          // WHERE status IN ('PENDING','EXPIRED')
    if (n == 0) return;                                           // already handled: duplicate IPN gets "02"
    if (!r.succeeded()) return;                                   // failed payment: no money to book or refund
    if (!bookings.markPaid(r.bookingId()))                        // booking already EXPIRED
        payments.markRefundPending(r.txnRef());                   // + refund outbox, key = txn_ref
}
```

Reconciliation filters the day with `paid_at >= '2026-11-18 00:00+07' AND paid_at < '2026-11-19 00:00+07'`, not `paid_at::date`.

## 4. Working with AI

**Give the AI:** the `FULL JOIN` reconciliation query, BDD scenarios for IPNs, CI tests that sign IPNs with a test key (no sandbox dependency).

**Check in AI-written code:**

- [ ] The IPN handler never ignores a successful IPN for an expired booking.
- [ ] The expiry job doesn't release bookings with a `PENDING` payment.
- [ ] IPNs and the query job call the same `apply` with a conditional update.
- [ ] Reconciliation filters days in `+07`, not with `::date`.

## 5. Exercises

### Exercise 1: Mismatches every morning

Every morning the reconciliation job reports dozens of `OURS_ONLY` and the same number of `UNKNOWN_TO_US`, all between 00:00 and 07:00. Finance checks by hand and they match. The AI suggests "ignore mismatches under 50 transactions". Diagnose and fix.

::::deep[Solution to Exercise 1]
The statement splits days in Vietnam time, while the query uses `paid_at::date`, which cuts in the session's zone (UTC). Transactions between 00:00 and 07:00 Vietnam time fall into "the day before" on our side.

Fix: filter with an explicit `+07` range, and also check the neighbouring day's statement for transactions near midnight before concluding `OURS_ONLY`. No ignore threshold: it hides real mismatches too.
::::

### Exercise 2: Paying from two tabs

A customer opens two tabs, clicks pay in both, and is charged twice. Design it so seats aren't double-sold and no extra money is kept.

::::deep[Solution to Exercise 2]
- At most **one** `PENDING` payment per booking: the second tab gets the existing URL (a unique partial index on `booking_id WHERE status = 'PENDING'`).
- If two successes still happen (the old URL expired and a new attempt was created), for the second one `apply` sees the booking is `PAID` and moves the payment to `REFUND_PENDING`, with a refund outbox keyed by `txn_ref`.
::::

## Summary

- A late successful IPN is still recorded as `SUCCEEDED`, then the seat is kept or refunded.
- URL expiry shorter than the hold; never release a booking with an open payment.
- IPNs and the query job go through one idempotent `apply`.
- Reconciliation `FULL JOIN` gives 5 outcomes; `OURS_ONLY` is the worst.
- Filter days with a `+07` range, not `::date`.

Read more: [Integrating the VNPay gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay).

## Useful phrases for interviews

- "A late IPN is still real money, so we always record it, then either re-acquire inventory or refund."
- "The payment URL expires before the seat hold, which makes late arrivals rare instead of routine."
- "The expiry job never releases a booking that still has a payment in flight; it asks the gateway first."
- "The IPN is the main path and the transaction-query job is the safety net, and both feed the same idempotent function."
- "Daily reconciliation does a full outer join between the gateway statement and our payments, cut by Vietnam-time day boundaries."
- "'Ours only' is the scariest category, because it may mean we issued tickets without collecting money."
- "We never depend on the sandbox in CI; tests sign their own IPN fixtures and hit the endpoint directly."
- "Every row in our failure-mode table has a test scenario written in Given/When/Then."
