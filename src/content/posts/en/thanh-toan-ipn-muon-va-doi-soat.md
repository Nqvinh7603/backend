---
title: "Payments after the integration: late IPNs, reconciliation and a failure-mode table"
description: "A customer is charged 3 million VND at minute 16, but the seat was released at minute 15, and the system quietly ignores the gateway's message. This post handles messages that come late, messages that never come, the end-of-day reconciliation, and a table of failures to write tests from."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [payment-reconciliation, late-ipn, payment-testing, failure-modes, vnpay]
---

> **Payment gateway integration** series: [1. Redirect, signatures and IPN](/en/posts/tich-hop-cong-thanh-toan-vnpay) · **2. Late IPNs, reconciliation and failure modes**

:::summary
If the gateway says it succeeded, the money has really been taken, so record it however late it arrives, and only then work out whether you can keep the seat or must refund. The message may never come, so you also need a job that asks the gateway. At the end of the day, compare your books with the statement, because some differences are invisible to both.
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

The system holds seats for 15 minutes. A customer opens the payment page at minute 13, hunts around for the OTP, and is charged 3,000,000 VND at minute 16. The expiry job released the seat at minute 15 and someone else has just booked it. The gateway sends an IPN saying it succeeded; the handler sees the booking is `EXPIRED` and ignores it.

There is no error in the log. The customer has lost their money, has no ticket, and the team only finds out when they call.

## Record the money first, sort out the seat later

The booking expiring is your business. The money has already left the customer's account, so the first step is always to record `SUCCEEDED` for that payment:

```java
@Transactional
public void apply(GatewayResult r) {
    int n = payments.markResult(r.txnRef(), r.status());          // WHERE status IN ('PENDING','EXPIRED')
    if (n == 0) return;                                           // already handled: duplicate IPN gets "02"
    if (!r.succeeded()) return;                                   // failed payment: no money to book or refund
    if (!bookings.markPaid(r.bookingId()))                        // booking already EXPIRED
        payments.markRefundPending(r.txnRef());                   // + refund outbox, key = txn_ref
}
```

If the booking has expired, `markPaid` tries to hold another seat in the same class. If there is one, the customer gets a ticket as usual. If not, the payment moves to `REFUND_PENDING` and a worker requests the refund. The status condition on the first line deals with the gateway calling twice.

## Making it rare

A refund is still a bad experience, so adjust the times. Let the payment URL expire after 15 minutes and hold the seat for 20. The customer can't pay once the seat is gone, and the gateway has 5 minutes to be slow. The expiry job also has to look at the `payment` table: if a booking still has a payment waiting, ask the gateway first, and release the seat only once it confirms nothing was paid.

Count the successful IPNs that arrive after their booking expired and put an alert on that number. If it isn't 0, the times still aren't right.

## When the message never comes

If your endpoint is down at that moment, or you change domains and forget to tell the gateway, the IPN is lost for good. So you also need a job that asks. VNPay has an API called `querydr`, and you use it to ask about each `txn_ref` that is overdue with no answer:

```java
@Scheduled(fixedDelay = 60_000)
void reconcilePending() {
    List<Payment> batch = tx.execute(s -> payments.lockStale(50));  // FOR UPDATE SKIP LOCKED, set last_queried_at
    for (Payment p : batch) {                                     // network calls AFTER commit, no locks held
        rateLimiter.acquire();                                    // respect the gateway's quota
        gateway.queryDr(p.txnRef()).ifPresent(paymentService::apply);
    }
}
```

The result goes into the same `apply` as above, so even if the IPN and the job arrive together, only one of them changes the status.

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

Some people want to drop the IPN and only ask the gateway, to keep things simple. Gateways limit how often you can ask, and customers would wait for the next run of the job to see their ticket. I keep the IPN as the main route.

## Comparing the books at the end of the day

Every day the gateway sends a statement. `FULL JOIN` it with your successful payments for the same day, so you see what is missing on either side.

If the gateway collected money and you still have `PENDING`, run `apply` with the data from the statement, then find out why both the IPN and the job missed it. If the gateway has a transaction you never created, raise the alarm: the merchant may be misconfigured or a key may have leaked. If the amounts differ, lock the order and investigate. The worst case is a payment you recorded as successful that the gateway doesn't have, because a ticket may have gone to someone who never paid.

The statement divides days by Vietnam time. Filter with a range that names its offset, `paid_at >= '2026-11-18 00:00+07' AND paid_at < '2026-11-19 00:00+07'`. If you keep a double-entry ledger, compare against that as well; see [booking and ledger](https://steelreed.com/en/posts/dat-ve-may-bay-booking-ledger-lich-su/).

## One test per failure

Gateway sandboxes come and go, so don't let CI depend on one. The tests sign their own IPNs with a test key and call the endpoint directly. This table is the list to write tests from, and to look things up in during an incident:

| What happens | What the system must do |
| --- | --- |
| The IPN arrives twice | the second changes no rows, reply `02` |
| Two IPNs at once | exactly one status change |
| Wrong signature | store it as received, reply `97` |
| Successful IPN, booking expired | hold a seat again, otherwise `REFUND_PENDING` |
| The IPN never arrives | the `querydr` job finds it |
| The database fails during an IPN | reply `99` so the gateway calls again |

## Exercises

### Exercise 1: Off every morning

Every morning the reconciliation job reports a few dozen transactions that only you have (`OURS_ONLY`) and the same number that only the gateway has (`UNKNOWN_TO_US`). All of them fall between 00:00 and 07:00. Accounting checks by hand and everything matches. AI suggests ignoring differences under 50 transactions. What do you think?

::::deep[Solution to Exercise 1]
Seven hours is exactly the gap between Vietnam time and UTC. The query uses `paid_at::date`, which cuts days in the session's time zone, UTC, so transactions from midnight to 7 a.m. count as the day before.

The fix: filter with a `+07` range as in the post. For transactions close to midnight, also check the neighbouring day's statement before deciding. Don't set a threshold to ignore, because on the day 30 transactions are really off you won't know either.
::::

### Exercise 2: Paying in two tabs

A customer opens two tabs, clicks pay in both, and is charged both times. How do you avoid selling twice and keeping money that isn't yours?

::::deep[Solution to Exercise 2]
Stop it early with a unique index on `booking_id` where `status = 'PENDING'`. The second tab gets the URL of the payment already waiting instead of creating a new one.

It can still slip through: the old URL expires, the customer starts a new attempt, and both succeed. Then `apply` records the second payment, sees the booking is already `PAID`, and moves this payment to `REFUND_PENDING`. The refund worker uses `txn_ref` as its idempotency key so it never refunds twice.
::::

## Useful phrases for interviews

- "A late IPN is still real money, so we always record it, then either re-acquire inventory or refund."
- "The payment URL expires before the seat hold, which makes late arrivals rare instead of routine."
- "The expiry job never releases a booking that still has a payment in flight; it asks the gateway first."
- "The IPN is the main path and the transaction-query job is the safety net, and both feed the same idempotent function."
- "Daily reconciliation does a full outer join between the gateway statement and our payments, cut by Vietnam-time day boundaries."
- "'Ours only' is the scariest category, because it may mean we issued tickets without collecting money."
- "We never depend on the sandbox in CI; tests sign their own IPN fixtures and hit the endpoint directly."
- "Every row in our failure-mode table has a test scenario written in Given/When/Then."
