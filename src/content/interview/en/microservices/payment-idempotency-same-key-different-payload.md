---
title: "The client sends the same idempotency key with a different body (amount, order_id). What should a payment API do?"
level: senior
access: max
order: 360
subtopic: resilience
tier: extended
tags: [idempotency, payment, api-design, rest]
posts: [rest-api-async-job-va-idempotency-key, idempotency-trong-he-thong-phan-tan]
related: [payment-idempotency-key-failures-ttl, idempotency-key-rest-api, idempotency-distributed-systems, payment-reconciliation-late-ipn]
quiz:
  question: "Call 1: `Idempotency-Key: abc`, charge 100k for order 42. Call 2: same key, charge 200k for order 42. What do you return?"
  options:
    - "200 OK and charge another 100k because the key only prevents duplicate requests"
    - "422: the key is bound to a different payload; the payment intent cannot change"
    - "200 OK with the first result, silently ignoring the new body"
    - "400 because keys cannot be reused within 24 hours"
  answer: 1
  why: "An idempotency key is a contract for one intent. Same key with a different payload hash is a client error; you must not apply the new body to the old charge. Return the stored result only when the payload matches."
  wrong:
    - "A key is bound to one payment intent. Charging more under the same key is the double charge the key exists to prevent."
    - "The client believes 200k was charged while it was 100k. Its bug gets hidden instead of surfaced."
    - "Reusing a key with the same payload is a valid retry and returns the stored result. The error here is the different payload."
---

## Short answer

Idempotency key plus **payload hash**: mismatch is **422**, match returns the stored response, first request still running is **409**.

```mermaid
flowchart TD
  R["Key + hash"] --> L{"Known key?"}
  L -->|"hash match"| S["Stored response"]
  L -->|"hash differs"| E["422"]
```

**3 points to say:**

1. Compare payload hash, not just the key.
2. Mismatch is a client error; do not “merge” a new body.
3. The last line of defense is still UNIQUE on `order_id` / ledger; see [TTL and PROCESSING](https://steelreed.com/en/interview/microservices/payment-idempotency-key-failures-ttl/).

## 1. What do you persist?

Like a receipt number: the same number with a different amount is rejected, not overwritten.

```sql
CREATE TABLE idempotency_keys (
  key TEXT PRIMARY KEY,
  request_hash BYTEA NOT NULL,
  status TEXT NOT NULL,
  response_status INT,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL
);
```

Hash only fields that **define the charge**; omit trace headers and client timestamps.

## 2. How is this different from generic REST headers?

[REST idempotency keys](https://steelreed.com/en/interview/web-api/idempotency-key-rest-api/) describe the general flow; payment APIs **must** check the payload because money cannot be undone by caching a response.

| Case | HTTP |
|---|---|
| New key | `201` / `200` after charge |
| Reused key, same body | the first status and body (including stored errors) |
| Reused key, different body | `422 Unprocessable Content` |
| Reused key, first request still running | `409 Conflict`, client retries later |

## 3. What do mobile SDKs get wrong?

- One key per **session** then change amount mid-flow → mismatch; document one key per **user action**.
- Retry after crash: the hashed fields must match the first call; normalise before hashing (field order, `100` vs `100.0`).
- Payment webhooks: idempotency on gateway `transaction_id`, not the client header.

## Follow-ups

- **Client-generated or server-issued keys?** Random UUID is fine with server-side storage; avoid guessable keys.
- **Idempotency key on GET?** Not needed; safe methods.
- **Trap:** “Same key always returns 200.” A matching payload replays the first status; a different payload gets `422`.
