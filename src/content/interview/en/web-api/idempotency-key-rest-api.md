---
title: "How do you let clients retry an order-creating POST without creating duplicates (idempotency key)?"
level: mid
access: pro
order: 250
subtopic: rest-design
tags: [idempotency, rest, reliability]
posts: [web-va-rest-api, pet-project-api-va-trien-khai, rest-api-async-job-va-idempotency-key]
related: [safe-vs-idempotent-http-methods, async-job-202-accepted-rest, timeout-budget-sync-service-calls, idempotency-distributed-systems]
quiz:
  question: "A client sends `POST /orders` with an `Idempotency-Key`, times out, and retries. When should the key be generated?"
  options:
    - "A new key per HTTP send so the server can tell attempts apart"
    - "The server generates it and returns it after creating the order"
    - "Once, when the user clicks to order, and kept the same for every retry"
    - "A hash of the timestamp at which each request is sent"
  answer: 2
  why: "The key identifies the user's action, not each send; a retry must carry the same key so the server returns the stored response. A fresh key each time looks like a new order."
---

## Short answer

The client generates **one unique key** (UUID) per operation, sends it in an **`Idempotency-Key`** header and **reuses it on retries**. The server stores the key under **`UNIQUE`**; a repeat request **gets the stored response back** instead of being processed again (how Stripe does it).

```mermaid
flowchart TD
  R["request + Idempotency-Key"] --> K{"key exists?"}
  K -->|"no"| P["process, store response<br/>same transaction"]
  K -->|"DONE, same hash"| S["return stored response"]
  K -->|"different body hash"| E["422"]
  K -->|"still PROCESSING"| C["409"]
```

**3 points to say:**

1. The client generates the key **when the user clicks**, not per HTTP send, and **keeps it on retries**.
2. The server stores the key under **`UNIQUE`** with a **body hash** and the response; different body → `422`, still running → `409`.
3. Save the response **in the same transaction** as the business write; keys expire after about **24 hours**.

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

## Follow-up questions

- **Can you use Redis `SET NX`?** For speed, yes, but if the business write goes to the DB, storing the key in the same DB transaction is what makes it safe.
- **Can't change the client?** A natural key (a client-side unique `order_ref`), or PUT with a client-chosen id.
- **Should keys be scoped to the caller?** Yes (`client_id`), to avoid collisions and leaking responses across tenants. Calls to the payment provider must pass an idempotency key down too.
- **Trap:** "`SELECT` to check the key, then insert." Two concurrent retries both pass; rely on the `UNIQUE` constraint.
