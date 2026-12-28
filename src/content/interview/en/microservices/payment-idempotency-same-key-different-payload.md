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
  why: "Each idempotency key is tied to one payment intent. Same key with a different payload hash is a client error; you must not apply the new body to the old charge. Return the stored result only when the payload matches."
  wrong:
    - "A key is bound to one payment intent. Charging more under the same key is the double charge the key exists to prevent."
    - "The client believes 200k was charged while it was 100k. Its bug gets hidden instead of surfaced."
    - "Reusing a key with the same payload is a valid retry and returns the stored result. The error here is the different payload."
---

## Short answer

Store the key with a hash of the payload. If the hash matches, return the stored response; if it differs, return 422; if the first request is still running, return 409.

```mermaid
flowchart TD
  R["Key + hash"] --> L{"Known key?"}
  L -->|"hash match"| S["Stored response"]
  L -->|"hash differs"| E["422"]
```

**3 points to say:**

1. Compare the payload hash as well as the key.
2. A mismatch is a client error; never apply the new body.
3. The last guard is UNIQUE on `order_id`; see [TTL and PROCESSING](https://steelreed.com/en/interview/microservices/payment-idempotency-key-failures-ttl/).

## 1. Store `request_hash` with the key to detect a changed body

Two requests carry `Idempotency-Key: abc` for order 42, first for 100k, then for 200k. If the server compares only the key, it replays the 100k result and the client believes it collected 200k. To catch this, the server has to remember the first body:

```sql
CREATE TABLE idempotency_keys (
  client_id TEXT NOT NULL,
  key TEXT NOT NULL,
  request_hash BYTEA NOT NULL,
  status TEXT NOT NULL,
  response_status INT,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (client_id, key)
);
```

Hash only the fields that decide the charge, such as the amount and `order_id`. Trace ids and client timestamps change on every send, so leave them out.

## 2. HTTP status for each way a key is reused

[REST idempotency keys](https://steelreed.com/en/interview/web-api/idempotency-key-rest-api/) describe the general flow. A payment API must also check the payload, because a wrong charge has to be refunded.

| Case | HTTP |
|---|---|
| New key | `201` / `200` after charge |
| Reused key, same body | the first status and body (including stored errors) |
| Reused key, different body | `422 Unprocessable Content` |
| Reused key, first request still running | `409 Conflict`, client retries later |

## 3. Mobile apps often create the key at the wrong moment

The app creates one key for the whole session, the customer goes back, changes the amount, taps pay and gets a 422. Create a new key each time the customer confirms a payment, and keep that key for its retries.

The server also needs to normalise before hashing. A different field order, or `100` versus `100.0`, is still the same request.

## Follow-up questions

- **Client-generated or server-issued keys?** A random UUID from the client is fine; avoid guessable keys.
- **How do you deduplicate the gateway's webhooks?** By the gateway's `transaction_id`, since a webhook doesn't carry the client's header.
- **Trap:** Returning 200 for every repeated key hides errors: if the first call was declined, the retry must get that same decline.
