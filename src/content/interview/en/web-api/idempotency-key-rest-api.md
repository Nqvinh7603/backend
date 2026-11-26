---
title: "How do you let clients retry an order-creating POST without creating duplicates (idempotency key)?"
level: mid
access: pro
order: 140
tags: [idempotency, rest, reliability]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, async-job-202-accepted-rest, timeout-budget-sync-service-calls]
---

## Short answer

The client generates a unique key (UUID) per business operation and sends it in an `Idempotency-Key` header, reusing the same key on retries. The server stores the key under a `UNIQUE` constraint along with a hash of the body and the first response; a repeated request with the same key gets the stored response back instead of being processed again. This is how Stripe and most payment APIs do it.

## Deep dive

### Storage table
```sql
CREATE TABLE idempotency_keys (
  client_id     BIGINT       NOT NULL,
  idem_key      VARCHAR(64)  NOT NULL,
  request_hash  CHAR(64)     NOT NULL,
  status        VARCHAR(16)  NOT NULL, -- PROCESSING | DONE
  response_code INT,
  response_body JSON,
  created_at    TIMESTAMP    NOT NULL,
  PRIMARY KEY (client_id, idem_key)
);
```

### Flow
1. `INSERT ... status=PROCESSING`. Success → first request, proceed.
2. Primary key violation → already seen:
   - different `request_hash` → `422`: reusing a key for a different request is a client bug.
   - `PROCESSING` → `409 Conflict` (or wait briefly): the earlier request is still running.
   - `DONE` → return the stored `response_code` + `response_body`.
3. Do the business work and mark `DONE` with the response **in the same transaction** as creating the order, so there's no "order created, response not saved" state.
4. Validation errors (`4xx`) may be left unstored so the client can fix and resend; infrastructure failures mid-way roll back and remove the key so a retry works.
5. Keys expire after about 24 hours (cleanup job or a Redis TTL).

### Booking example
`POST /bookings` with `Idempotency-Key`: on a flaky network the mobile app retries 3 times and still gets one booking, and all three calls return `201` with the same `bookingId`. The client should generate the key when the user taps "Book", not per HTTP attempt.

## Tips & follow-ups

- Follow-up: can you use Redis `SET NX`? Yes for speed, but if the business write goes to the DB, storing the key in the same DB transaction is what makes it airtight.
- Alternatives when you can't change clients: a natural key (a client-side unique `order_ref`), or PUT with a client-chosen id.
- Senior point: scope keys to the caller (`client_id`) to avoid collisions and leaking responses across tenants.
- Calls to a payment provider must pass an idempotency key downstream too — idempotency has to span the whole chain.
- **Common misconception:** checking "does the key exist" with a `SELECT` before inserting. Two concurrent retries both pass; rely on the `UNIQUE` constraint.
