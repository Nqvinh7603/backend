---
title: "How do you let clients retry an order-creating POST without creating duplicates (idempotency key)?"
level: mid
access: pro
order: 250
subtopic: rest-design
tags: [idempotency, rest, reliability]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, async-job-202-accepted-rest, timeout-budget-sync-service-calls, idempotency-distributed-systems]
---

## Short answer

The client generates **one unique key** (a UUID) per business operation, sends it in an **`Idempotency-Key`** header, and **reuses the same key on retries**. The server stores the key under a **`UNIQUE` constraint** along with a hash of the body and the first response; a repeat request with the same key **gets the stored response back** instead of being processed again. This is how Stripe and most payment APIs do it. Idempotency in general and delivery semantics are in [What is idempotency](/en/interview/microservices/idempotency-distributed-systems/); this question covers only the REST API server side.

## 1. What does the key table look like?

```sql
CREATE TABLE idempotency_keys (
  client_id     BIGINT      NOT NULL,
  idem_key      VARCHAR(64) NOT NULL,
  request_hash  CHAR(64)    NOT NULL,
  status        VARCHAR(16) NOT NULL,   -- PROCESSING | DONE
  response_code INT,
  response_body JSON,
  created_at    TIMESTAMP   NOT NULL,
  PRIMARY KEY (client_id, idem_key)
);
```

## 2. What is the processing flow?

1. **`INSERT ... status=PROCESSING`**. Success: this is the first request, continue.
2. **Primary-key violation**, i.e. it already exists:
   - Different `request_hash` → **`422`**: reusing a key for a different request is a client error.
   - `PROCESSING` → **`409`** (or a short wait): the earlier request is still running.
   - `DONE` → return the stored `response_code` + `response_body`.
3. Create the order and set `DONE` + response **in the same transaction**, so there's no "order created but response not stored" state.
4. Validation errors (`4xx`) may be left unstored so the client can fix and resend; infrastructure failures midway roll back and remove the key so retries work.
5. Keys expire after **about 24 hours** (a cleanup job or TTL).

## 3. A hotel booking example?

`POST /bookings` with an `Idempotency-Key`: on a flaky network the mobile app retries 3 times and there is still **only one booking**; all three calls get `201` with the same `bookingId`. The client creates the key **when the user taps "Book"**, not on every HTTP send.

## Summary

- The client creates one key per operation and reuses it on retry.
- The server stores the key with UNIQUE, a body hash and the response.
- Repeat: return the old response; different body: 422; still running: 409.
- Store the response in the same transaction as the business change.

## Follow-up questions

- **Can you use Redis `SET NX`?** For speed, yes, but if the business write goes to the DB, storing the key in the same DB transaction is what makes it safe.
- **Can't change the client?** A natural key (a client-side unique `order_ref`), or PUT with a client-chosen id.
- **Should keys be scoped to the caller?** Yes (`client_id`), to avoid collisions and leaking responses across tenants. Calls to the payment provider must pass an idempotency key down too.
- **Trap:** "`SELECT` to check the key, then insert." Two concurrent retries both pass; rely on the `UNIQUE` constraint.
