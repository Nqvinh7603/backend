---
title: "Payments after the integration: late IPNs, reconciliation and a failure-mode table"
description: "The operations side of integrating a VNPay-style gateway: a case study of a successful IPN arriving after inventory was released, the transaction-query job, reconciling the gateway statement with the database and the ledger, BDD-style sandbox testing, and a complete failure-mode table."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [payment-reconciliation, late-ipn, payment-testing, failure-modes, vnpay]
---

> **Payment gateway integration** series: [1. Redirect, signatures and IPN](/en/posts/tich-hop-cong-thanh-toan-vnpay) · **2. Late IPNs, reconciliation and failure modes**

[Part 1](/en/posts/tich-hop-cong-thanh-toan-vnpay) completed the redirect integration: the backend creates a `PENDING_PAYMENT` booking and a `PENDING` **payment attempt** (the `payment` table, one `txn_ref` per attempt, at most one open attempt per booking), signs the URL with HMAC-SHA512, and receives the IPN in an idempotent handler. At the heart of the handler is an `apply(result)` function running in one transaction: it moves the payment from `PENDING` or `EXPIRED` to `SUCCEEDED`/`FAILED` with a conditional update, then moves the booking from `PENDING_PAYMENT` to `PAID`; a statement that updates 0 rows means it was already processed or the state is no longer valid.

This part is about what happens once the integration "works": IPNs that arrive late, IPNs that never arrive, numbers that disagree with the gateway, and how to test so you don't discover all that in production. The SQL here was run on PostgreSQL 16.

Read first: [part 1](/en/posts/tich-hop-cong-thanh-toan-vnpay), and [the booking and ledger post](/en/posts/dat-ve-may-bay-booking-ledger-lich-su) for the ledger.

## 1. Case study: the IPN that arrives after inventory was released

**Context.** A booking holds seats for 15 minutes. The customer opens the gateway page at minute 13, is slow with the OTP, and the bank charges the card at minute 16. The expiry job ran at minute 15, moved the booking to `EXPIRED` and released the seats; another customer has just bought exactly those seats. The successful IPN arrives at minute 16.

**Constraints.** Real money has been taken, so the IPN can't be "ignored". The seat may be gone. The customer must not lose money, and two people must not end up with the same seat.

**Options.**

1. **Prevent it upfront**: make `vnp_ExpireDate` shorter than the hold (URL 15 minutes, seats 20 minutes), and have the expiry job **not** release bookings that still have a `PENDING` payment within its deadline plus a buffer. This cuts the probability sharply but not to zero (the gateway can be slow, clocks drift).
2. **Ask before releasing**: for bookings with an open payment, the job calls the transaction-query API and releases only when the gateway confirms nothing was paid.
3. **When a late IPN still arrives**: record the payment as `SUCCEEDED` (the money is real) and try to **re-acquire inventory**: if the flight still has a seat in the same class, hold it and move the booking to `PAID`; otherwise move the payment to `REFUND_PENDING`, run the automatic refund and notify the customer.

**Chosen design**: all three. (1) and (2) make the case rare; (3) makes the rare case come out right. The expiry job's SQL has a "no open payment" condition:

```sql
UPDATE booking b
SET    status = 'EXPIRED', version = version + 1, updated_at = now()
WHERE  b.status = 'PENDING_PAYMENT' AND b.expires_at < now()
  AND NOT EXISTS (
        SELECT 1 FROM payment p
        WHERE  p.booking_id = b.booking_id AND p.status = 'PENDING'
          AND  p.expires_at > now() - interval '5 minutes')     -- buffer for a slow gateway
RETURNING booking_id;
```

:::pitfall[The expiry job releases inventory without knowing a payment is in progress]{level=senior}
A naive "expired booking, release the seats" job looks only at the booking's `expires_at`. If the customer is on the gateway page (OTP entered, the bank processing), the job releases the seats, someone else buys them, and then the successful IPN arrives: the customer has been charged for seats that no longer exist. The job must skip bookings that still have a `PENDING` payment within its deadline plus a buffer, and for payments past their deadline it must ask the gateway through the transaction-query API before releasing. Add a metric "successful IPNs for expired bookings": anything above zero is a sign the time windows are set wrong.
:::

And the branch of `apply` for a booking that is no longer `PENDING_PAYMENT` (the booking UPDATE touched 0 rows):

```sql
UPDATE payment SET status = 'REFUND_PENDING', updated_at = now()
WHERE  txn_ref = :txnRef AND status = 'SUCCEEDED';
-- + insert a "refund" outbox row with idempotency key = txn_ref, and notify the customer
```

Both were tested: an overdue booking whose `PENDING` payment is still valid for another 2 minutes is not expired (0 rows); a successful IPN for an `EXPIRED` booking moves the payment `EXPIRED → SUCCEEDED → REFUND_PENDING` in one transaction, and the booking stays `EXPIRED`.

:::tradeoff[Late IPN: try to keep the booking or refund straight away]{level=senior}
- **Try to keep the booking** (another seat in the same class, at the locked-in price): the best experience; the customer never knows anything went wrong. But the price may have gone up (who absorbs the difference?), and if only another class is left you need a clear product rule.
- **Automatic refund**: simple and always right about the money; the customer has to book again, possibly at a higher price, and a card refund takes days.
- **Manual review queue**: only fits very small volumes; the customer's money is stuck while they wait.
The decision belongs to product and finance; the engineer's job is to make the case **rare** (URL deadline shorter than the hold, ask the gateway before releasing) and **never silent** (the payment is always recorded, there's a `REFUND_PENDING` status, a metric and an alert).
:::

## 2. Reconciliation

Reconciliation means making three sources agree: the status in our database, the ledger, and the gateway's data. It runs at two rhythms.

### 2.1. Near real time: querying transactions

A job runs every few minutes, picks `PENDING` payments past `expires_at` (or where the customer came back but the IPN hasn't), calls the gateway's transaction-query API (on VNPay, the `querydr` command, called server to server with its own signature over a fixed field order), and passes the result through **the same `apply` function** as the IPN ([part 1](/en/posts/tich-hop-cong-thanh-toan-vnpay)). If the gateway can't find the transaction or reports it unpaid, the payment moves to `EXPIRED`. Network errors wait for the next run. Work in small batches and respect the gateway's rate limits.

:::tradeoff[Wait for the IPN or actively query the gateway]{level=senior}
- **Only wait for the IPN**: cheap, no extra requests; but the IPN can be lost entirely (our endpoint down longer than the gateway's retry window, a wrong IPN URL after a domain change).
- **Only query the gateway** (polling every order): certain, but expensive in requests, rate-limited, and slower than the IPN.
- **IPN as the main path, queries as the safety net**: query only payments past their deadline with no result, or when the return URL beats the IPN. Both paths feed one idempotent function, so duplicates are harmless.
:::

### 2.2. Daily: matching the statement against the database and ledger

The gateway provides a daily transaction statement as a file or an API. Load it into a staging table `gateway_statement` and compare it with the successful payments of the same day (in Vietnam time):

```sql
WITH g AS (
  SELECT * FROM gateway_statement WHERE statement_date = DATE '2026-11-18'
), ours AS (
  SELECT * FROM payment
  WHERE  status IN ('SUCCEEDED', 'REFUND_PENDING', 'REFUNDED')
    AND  paid_at >= TIMESTAMPTZ '2026-11-18 00:00+07' AND paid_at < TIMESTAMPTZ '2026-11-19 00:00+07'
)
SELECT coalesce(g.txn_ref, ours.txn_ref) AS txn_ref,
       CASE
         WHEN ours.txn_ref IS NULL AND p.payment_id IS NULL THEN 'UNKNOWN_TO_US'
         WHEN ours.txn_ref IS NULL                          THEN 'NOT_PAID_HERE'
         WHEN g.txn_ref IS NULL                             THEN 'OURS_ONLY'
         WHEN ours.amount <> g.amount                       THEN 'AMOUNT_MISMATCH'
         ELSE 'MATCHED'
       END AS result
FROM g
FULL JOIN ours ON ours.txn_ref = g.txn_ref
LEFT JOIN payment p ON p.txn_ref = g.txn_ref;
```

:::pitfall[Cutting reconciliation days in UTC while the gateway's statement uses Vietnam time]{level=mid}
Domestic gateways usually cut statement days in Vietnam time (GMT+7), while `paid_at` is a `timestamptz`, and a filter written as `paid_at::date = '2026-11-18'` cuts the day in the session's time zone (usually UTC on a server). Every transaction between 00:00 and 07:00 Vietnam time falls into "the previous day", and every morning reconciliation reports dozens of fake `OURS_ONLY` and `UNKNOWN_TO_US` rows. Filter with an explicit, zone-qualified instant range (`paid_at >= '2026-11-18 00:00+07' AND paid_at < '2026-11-19 00:00+07'`), and before declaring a mismatch, also check the neighbouring day's statement for transactions close to midnight.
:::

Run against prepared data, it produces all five categories:

| Result | Meaning | Action |
| --- | --- | --- |
| `MATCHED` | Agrees | Nothing |
| `NOT_PAID_HERE` | The gateway collected; we still have `PENDING`/`EXPIRED` | Both the IPN and the query missed it: run `apply` from the statement data, investigate why |
| `UNKNOWN_TO_US` | The gateway has a transaction we never created | Serious: wrong merchant, leaked key, or a test environment pointing at production; raise an alarm |
| `OURS_ONLY` | We recorded success; the gateway has nothing | The most serious: tickets may have been issued without payment; check with the gateway immediately |
| `AMOUNT_MISMATCH` | Different amounts | A unit bug or another bug; freeze the order, investigate |

Then comes **payout** reconciliation: the gateway pays into the bank after deducting fees (typically T+1). Record a `SETTLEMENT` transaction in the ledger (debit bank, debit fees, credit the gateway clearing account) and check that the clearing account's balance comes back to exactly what hasn't been paid out yet. How to write these entries is in [the booking and ledger post](/en/posts/dat-ve-may-bay-booking-ledger-lich-su).

## 3. Testing in the sandbox

The gateway provides a sandbox with its own `vnp_TmnCode` and hash secret when you register a test account, plus test cards published on the sandbox site (for VNPay, a domestic NCB bank card with a fixed OTP; take the current details from the sandbox site). A few notes:

- **The IPN needs a public URL**: a dev machine can't receive it. Use a tunnel (cloudflared, ngrok) to your machine, or deploy to a staging environment with a real domain.
- **Don't depend on the sandbox in CI**: it's slow and sometimes down for maintenance. Automated tests sign IPN parameter sets themselves with the test key and call the endpoint directly.
- **Write BDD tests, one scenario per failure mode**:
  - *Given* a `PENDING` payment of 3,000,000 VND, *When* a valid successful IPN arrives, *Then* the payment is `SUCCEEDED`, the booking is `PAID` at version 2, the ledger balances, and the reply is `00`.
  - *Given* that IPN was processed, *When* the same IPN arrives again, *Then* no row changes and the reply is `02`.
  - *Given* anything, *When* an IPN has a wrong signature, *Then* no row changes, the reply is `97`, and the callback is stored with `signature_ok = false`.
  - *Given* a 3,000,000 VND payment, *When* the IPN says `vnp_Amount = 290000000`, *Then* the reply is `04` and an alert fires.
  - *Given* an `EXPIRED` booking, *When* a successful IPN arrives, *Then* the payment is `REFUND_PENDING` and a refund outbox row exists.
  - *Given* two identical IPNs arriving at once, *When* they're processed in parallel, *Then* there's exactly one state transition and one set of entries.
- **Integration tests with Testcontainers PostgreSQL** for these scenarios, because they depend on the real behaviour of conditional updates and unique constraints.

## 4. Failure-mode table

| Failure | Consequence if unhandled | Handling |
| --- | --- | --- |
| The IPN never arrives | The customer paid, the booking waits and then expires | Transaction-query job; daily statement reconciliation |
| The IPN arrives several times | Double ledger entries, tickets issued twice | Conditional update on status, unique `gateway_txn_no`, reply `02` |
| IPNs arrive concurrently | Two threads both pass the checks | The conditional update arbitrates, the unique constraint is the last net |
| The IPN arrives after expiry | The customer loses money or a seat is sold twice | Section 1: URL deadline shorter than the hold, ask before releasing, `REFUND_PENDING` |
| The return URL beats the IPN | The page wrongly shows failure | The frontend asks the backend and accepts "confirming" |
| The customer closes the browser | No return URL | Fine: the IPN and queries still update; the confirmation email goes through the outbox |
| The customer clicks pay twice, two tabs | Two attempts, both may succeed | One `PENDING` payment per booking (return the old URL); a second success → `REFUND_PENDING` |
| Wrong signature | Fraud or an encoding bug | Reply `97`, store the callback, alert when the rate rises |
| Amount mismatch | Under- or over-charging | Reply `04`, freeze the order, one single place for unit conversion |
| DB down when the IPN arrives | The result is lost | Reply `99` so the gateway resends; the query job fills the gap |
| Gateway down when creating the URL | The customer can't pay | Short timeouts, a retry message, don't extend holds because of it |
| A refund fails | The customer doesn't get their money back | `REFUND_PENDING` with retries and an idempotency key, alert after N hours |

## Exercises

### Exercise 1: Write the reconciliation query

Task: given a `gateway_statement(statement_date, txn_ref, gateway_txn_no, amount, status)` table loaded from the gateway's file, write a query that classifies every transaction of the day as matched, missing on our side, missing on the gateway's side, amount mismatch, or unknown.

Solution: the SQL in section 2.2. Points to think about: filter the day in **Vietnam time** (`paid_at` is a `timestamptz`, and the day boundary is 00:00+07), use a `FULL JOIN` to see gaps on both sides, and separate "we have a payment but it didn't succeed" from "we have no payment at all", because they're handled completely differently. Transactions around midnight can land in two different files; check the next day's file before concluding `OURS_ONLY`.

### Exercise 2: Design the transaction-query job

Task: describe a job that "patches" `PENDING` payments that never got an IPN, safe with several instances running and staying under the gateway's rate limit.

Solution: every minute, take a batch of 50 `PENDING` payments with `expires_at < now() - interval '2 minutes'` using `FOR UPDATE SKIP LOCKED` (instances share batches; see [the seat-holding post](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)), call the query API **after committing** the batch-selection transaction (never hold locks during a network call; add a `last_queried_at` column, updated in the selection transaction, so the next run doesn't pick the same rows right away), and feed results into the shared `apply` function. Use a rate limiter on our side (a token bucket) matching the gateway's quota. After N attempts with no result, alert a human.

## Interview questions

### Junior

:::interview[What is payment reconciliation, and why do you need it when you already have IPNs?]{level=junior}
Reconciliation compares our transaction data (the payment table, the ledger) with the gateway's data (statements, payouts) to find discrepancies. IPNs can be lost, late, or mishandled by a bug; only reconciliation catches "the gateway collected but we never recorded it" or "we recorded success but the gateway has nothing". Without it, discrepancies only surface when a customer complains or when accounting closes the books.
:::

### Mid

:::interview[Why must the payment URL expire before the seat hold does?]{level=mid}
If they're equal or the URL lasts longer, a customer can pay at the last moment while the job has already released the seat to someone else, producing a late IPN for an expired booking. Make `vnp_ExpireDate` shorter (URL 15 minutes, seats 20 minutes) and give the expiry job a buffer for open payments; the gateway then refuses payment after the URL deadline, and late arrivals become rare.
:::

:::interview[How do you run the transaction-query job safely on several instances?]{level=mid}
Each run takes a batch of overdue PENDING payments with `FOR UPDATE SKIP LOCKED` so instances share the work, updates `last_queried_at` and commits before making network calls (no locks held while waiting on the gateway), calls the query API through a rate limiter sized to the gateway's quota, and feeds results to the idempotent apply function. If two instances ever process the same payment, the conditional update still allows only one state transition.
:::

:::interview[What is settlement and how do you record it in the ledger?]{level=mid}
It's when the gateway pays the money it collected into the merchant's bank account, typically T+1, after deducting fees and any refunds. Record it as one multi-legged transaction: debit the bank for the net amount, debit a fee expense account, credit the gateway clearing account. After settlement, the clearing account's balance should equal what hasn't been paid out yet; a gap is a signal to reconcile.
:::

### Senior

:::interview[A successful IPN arrives after the booking expired and the seat was sold to someone else. What do you do?]{level=senior}
Record the payment as successful, because the money is real, then try to hold another seat in the same class at the locked-in price; if that fails, move it to REFUND_PENDING, refund automatically and notify the customer. More importantly, make it rare: a URL deadline shorter than the hold, an expiry job that doesn't release bookings with open payments, and a gateway query before releasing. Keep a metric and an alert on REFUND_PENDING counts.
:::

:::interview[How would you design reconciliation with a payment gateway?]{level=senior}
Two rhythms. Near real time: a transaction-query job for overdue payments with no result, sharing the idempotent function with the IPN. Daily: load the gateway's statement, FULL JOIN it with successful payments for the day in Vietnam time, and classify rows as matched, missing on our side, missing on the gateway's side, amount mismatch, or unknown; each category has its own procedure. Then reconcile payouts: record settlement in the ledger and check the clearing account balance.
:::

:::interview[How do you test a payment integration without depending on the gateway's sandbox in CI?]{level=senior}
Test the signature against a fixed parameter set and expected signature. Integration tests with Testcontainers: sign IPN parameter sets with the test key and call the endpoint directly, one BDD scenario per failure mode (success, resend, concurrency, bad signature, wrong amount, late arrival). Put the gateway's APIs (URL creation, queries) behind an interface and stub them with WireMock. Use the real sandbox only for manual smoke tests or a nightly run through a tunnel.
:::

## Useful phrases for interviews

- "A late IPN is still real money, so we always record it, then either re-acquire inventory or refund."
- "The payment URL expires before the seat hold, which makes late arrivals rare instead of routine."
- "The expiry job never releases a booking that still has a payment in flight; it asks the gateway first."
- "The IPN is the main path and the transaction-query job is the safety net, and both feed the same idempotent function."
- "Daily reconciliation does a full outer join between the gateway statement and our payments, cut by Vietnam-time day boundaries."
- "'Ours only' is the scariest category, because it may mean we issued tickets without collecting money."
- "We never depend on the sandbox in CI; tests sign their own IPN fixtures and hit the endpoint directly."
- "Every row in our failure-mode table has a test scenario written in Given/When/Then."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
