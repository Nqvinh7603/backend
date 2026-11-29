---
title: "Payment gateway integration: how does IPN differ from the return URL, and what must the IPN handler check?"
level: junior
access: pro
order: 710
subtopic: integrations
tags: [payment, ipn, vnpay, security]
posts: [tich-hop-cong-thanh-toan-vnpay, idempotency-kafka-va-ipn-thanh-toan]
related: [webhook-handler-security-ordering, payment-reconciliation-late-ipn, kafka-dual-write-outbox]
---

## Short answer

**IPN** (Instant Payment Notification) is a **signed server-to-server** callback and **the source of truth** for the payment result; the gateway resends it until it gets a valid response. The **return URL** is the browser coming back: its parameters **can be edited**, and it may **never arrive** if the customer closes the tab, so it's **for display only**. The amount is always **computed by the backend from the DB and signed into the URL**.

## 1. Why does the backend compute the amount?

- The frontend is in the user's hands: editing a request to pay **1,000 VND for a 6-million ticket** takes seconds.
- The backend computes it from the booking and signs it with **HMAC** (e.g. HMAC-SHA512 with the hash secret) into the URL; the gateway checks the signature, so the amount can't be altered in transit.

## 2. What does HMAC protect, and what not?

| Protects | Doesn't protect (needs more) |
|---|---|
| Integrity: without the secret you can't change the amount | Replays → state machine + unique constraint |
| Origin: you can't forge an IPN | Confidentiality → HTTPS |
| | Leaked secrets → a secret manager, key rotation |

## 3. In what order does the IPN handler check? (VNPay-style codes)

1. **Store the raw** callback in `gateway_callback`.
2. Bad signature → `97`.
3. Transaction not found → `01`.
4. Amount mismatch (watch the units, **VNPay multiplies by 100**) → `04`.
5. Already finalised → `02`.
6. Change state with a **conditional UPDATE** → `00`. A failed payment is also recorded and answered with `00` so the gateway stops resending.
7. System error → `99` so the gateway retries.

Compare signatures in **constant time** (`MessageDigest.isEqual`).

## 4. Why keep payments separate from bookings?

- One booking has **several attempts**: card declined, URL expired, method changed.
- Each attempt needs **its own reference** because the gateway rejects duplicates.
- A **partial unique index** enforces "at most one open attempt".

## Summary

- The signed IPN is the source of truth; the return URL is display only.
- The backend computes and signs the amount.
- Handler: store raw, check signature, order, amount, state, then a conditional UPDATE.
- Payments separate from bookings, one reference per attempt.

## Follow-up questions

- **What does the return page show before the IPN arrives?** Ask the backend and show "confirming"; never conclude from URL parameters.
- **Should the handler do a lot?** No: just change state and respond fast; emails and ticket issuing go through an outbox.
- **Trap:** "Mark the order paid when the browser hits the return URL." Users can edit the parameters, and many close the tab before returning.

::::deep[Why a system error returns 99 but a business failure returns 00]
The response code **controls the gateway's resending**, not the payment result. A failed payment (customer cancelled, card declined) is information fully received: record it and return `00` so the gateway stops. A system error (DB down) means you **haven't recorded it**: return `99` so the gateway resends later, and since the handler is idempotent, the resend does no harm.
::::
