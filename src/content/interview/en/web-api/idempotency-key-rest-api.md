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
  wrong:
    - "With a new key per send, the server treats the retry as a new operation and creates another order."
    - "The client timed out, so it never got the response with the key. The retry carries nothing the server can match."
    - "Each send has a different timestamp, so a different hash: the retry carries another key and counts as a new order."
---

## Short answer

The client creates **one unique key** per operation, sends it as **`Idempotency-Key`** and **keeps it on retries**. The server stores it with **`UNIQUE`**, and a repeat **gets the old result back**.

```mermaid
flowchart TD
  R["request + Idempotency-Key"] --> K{"key exists?"}
  K -->|"no"| P["process, store response<br/>same transaction"]
  K -->|"DONE, same hash"| S["return stored response"]
  K -->|"different body hash"| E["422"]
  K -->|"still PROCESSING"| C["409"]
```


**3 points to say:**

1. Create the key when the user clicks.
2. The server stores the key and the response.
3. Save it in the same transaction as the business data.

## 1. Why is it needed?

Like a parcel tracking number: you can call twice about the same number, and the post office doesn't send a second parcel.

On a flaky network the client sends `POST /orders`, times out, and **doesn't know whether the order was created**. Resending without a key creates **a second order**.

## 2. How does the server handle it?

1. `INSERT` the key with status `PROCESSING`. Success: this is the first time, carry on.
2. The key already exists:
   - Different body from the first time → **`422`**.
   - Still running → **`409`**.
   - Finished → return **the stored response as is**.
3. Create the order and store the response **in one transaction**; keys expire after about **24 hours**.

## 3. A booking example?

A mobile app retries `POST /bookings` three times with the same `Idempotency-Key`: still **one booking**, and all three get `201` with the same `bookingId`.

## Follow-up questions

- **Can Redis `SET NX` do it?** For speed, yes, but storing the key in the DB within one transaction is what's certain.
- **Should keys be tied to the caller?** Yes (`client_id`), to avoid clashes between customers.
- **Trap:** "`SELECT` the key, then insert." Two concurrent retries both pass; rely on UNIQUE.
