---
title: "Payment gateway integration: how does IPN differ from the return URL, and what must the IPN handler check?"
level: junior
access: pro
order: 110
tags: [payment, ipn, vnpay, security]
posts: [tich-hop-cong-thanh-toan-vnpay, idempotency-kafka-va-ipn-thanh-toan]
related: [webhook-handler-security-ordering, payment-reconciliation-late-ipn, kafka-dual-write-outbox]
---

## Short answer

IPN is a signed server-to-server callback and the source of truth for the payment result; the gateway resends it until it gets a valid response. The return URL is the browser coming back: its parameters can be tampered with and it may never arrive if the customer closes the tab, so it's display-only. The amount is always computed by the backend from the DB and signed into the URL; the IPN handler checks signature, order, amount and state before transitioning.

## Deep dive

### Why the backend computes the amount

The frontend is in the user's hands: editing a request to pay 1,000 VND for a 6-million ticket takes seconds. The backend computes it from the booking and signs it with HMAC (e.g. HMAC-SHA512 with the hash secret); the gateway verifies the signature, so the amount can't be changed in transit.

### What HMAC does and doesn't protect

- Protects: integrity and origin (without the secret nobody can change the amount or forge an IPN).
- Doesn't protect: replay (needs a state machine + unique constraint), confidentiality (needs HTTPS), a leaked secret (needs a secret manager and key rotation).

### Check order in the IPN handler (VNPay-style codes)

1. Store the raw callback in `gateway_callback`.
2. Bad signature → `97`.
3. Transaction not found → `01`.
4. Amount mismatch (mind the unit, VNPay multiplies by 100) → `04`.
5. Already finalised → `02`.
6. Transition state with a conditional UPDATE → `00`. Failed payments are recorded too and get `00` so the gateway stops resending.
7. System error → `99` so the gateway retries.

### A payment table separate from booking

A booking has many attempts (card declined, URL expired, method changed); each needs its own reference because the gateway rejects duplicate references. A partial unique index enforces "at most one open attempt".

## Tips & follow-ups

- Follow-up: "What does the return page show if IPN hasn't arrived?" → ask the backend, show "confirming", never conclude from URL parameters.
- Compare signatures in constant time (`MessageDigest.isEqual`).
- Senior angle: the handler only transitions state and replies fast; side effects (email, ticket issuing) go through an outbox.
- **Common misconception:** marking the order paid when the browser hits the return URL. Users can edit parameters, and many close the tab before returning.
