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

The client creates one key per operation, sends it in the `Idempotency-Key` header and keeps it on retries. The server stores it in a `UNIQUE` column and, when the key comes back, returns the stored response.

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

## 1. A timeout doesn't tell you whether the order exists

`POST /orders` takes 3 seconds and the client only waits 2. The client reports an error while the server finishes the order. Resending creates a second order; not resending may lose the order if the first attempt really failed.

Create the key when the user clicks Order, and the resend carries the same one, so the server recognises the operation. A new key per send would look like a new order.

## 2. How the server handles `Idempotency-Key`

First the server `INSERT`s the key with status `PROCESSING` and commits right away. If the insert works, this is the first attempt and processing continues. If it hits the `UNIQUE` constraint, the server reads the existing row:

- The body hash differs from the first time: return `422`, since the key was reused for another order.
- Still `PROCESSING`: return `409`; the client waits and tries again.
- Already `DONE`: return the stored response as is.

## 3. Save the order and the response in one transaction

Creating the order, storing the response and setting `DONE` must commit together. Split them, and an app that stops in between leaves an order whose key isn't `DONE`.

If the app stops before that commit, the key is stuck in `PROCESSING`. Give that status a time limit so a later attempt can process it again. Keep finished keys for about 24 hours.

## Follow-up questions

- **Can Redis `SET NX` do it?** Yes, but Redis can't commit together with the DB. When you need certainty, keep the key in the DB.
- **Should keys be tied to the caller?** Yes, use `UNIQUE (client_id, key)` so two customers' keys never clash.
- **Trap:** If you `SELECT` the key and then `INSERT` with no `UNIQUE`, two simultaneous retries both find nothing and create two orders.
