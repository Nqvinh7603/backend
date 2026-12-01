---
title: "A create-transaction API call timed out: do you resend, and how do you claim idempotency keys around external calls?"
level: senior
access: pro
order: 340
subtopic: resilience
tags: [idempotency, timeout, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan, timeout-retry-va-circuit-breaker]
related: [idempotency-distributed-systems, timeout-retry-backoff-jitter, payment-reconciliation-late-ipn, idempotency-key-rest-api]
quiz:
  question: "A call to a payment provider to create a charge times out, and the provider has no idempotency key support. What should you do?"
  options:
    - "Resend right away, since a timeout means the charge failed"
    - "Tell the customer it failed and let them pay again"
    - "Cancel the order and create a new charge with a new reference"
    - "Query status by reference, mark `UNKNOWN`, let reconciliation decide"
  answer: 3
  why: "A timeout means unknown: the provider may already have charged. Resending, or letting the customer pay again, without a key is how you charge twice; query the status and let reconciliation decide."
---

## Short answer

**A timeout means "unknown"**: the other side may already have created the transaction. Only resend with an **idempotency key**; without one, **query the status** by your own reference, mark it **`UNKNOWN`** and let **reconciliation** settle it.

```mermaid
flowchart TD
  T["External call times out"] --> K["Have an idempotency key?"]
  K -->|"yes"| R["Resend with same key"]
  K -->|"no"| Q["Query status by reference"]
  Q -->|"still unclear"| U["UNKNOWN, await reconciliation"]
```

**3 points to say:**

1. **A timeout is "unknown"**, not a failure; resending without a key is how you **charge the customer twice**.
2. When the work lives in **one DB**: claim the key, change the data and store the response **in the same transaction**.
3. With an external call: **two phases IN_PROGRESS → COMPLETED**, no transaction held while waiting on HTTP; a stuck key frees when its **lease expires**, a different body is caught by the **fingerprint**.

## 1. When everything lives in one DB?

Claim the key, change the data and store the response **in one transaction**; concurrent duplicates wait on the unique index. This only works when there's **no external I/O**. The key table, 409/422 codes and TTL are in [Idempotency keys for a REST API](/en/interview/web-api/idempotency-key-rest-api/); idempotency in general is in [What is idempotency](/en/interview/microservices/idempotency-distributed-systems/).

## 2. With an external call: two phases

```text
1. INSERT idempotency_key(key, status=IN_PROGRESS, locked_until=now()+30s)  -- commit
2. Call the external API, passing that same key (Idempotency-Key header)
3. UPDATE status=COMPLETED, response=...                                     -- commit
```

Never hold a transaction open while waiting on HTTP. You must handle:

- A duplicate while the key is **IN_PROGRESS** → `409`; same key with a different body (compare a **fingerprint**) → `422`, as on any server.
- A key **stuck** because the process died between steps 2 and 3 → the lease expires so a later attempt can continue; safe **only because** the external call is idempotent on the key too.

## 3. Which timeouts are safer to retry?

- **Connect timeout**: the request never left → safer to retry.
- **Read timeout**: it may have been processed → retry only with a key.

## 4. A real bug

- A user saw "room already booked" right after booking successfully.
- The retry reran the whole flow and found the nights BOOKED **by its own first attempt**.
- Fix: unique `(user_id, request_id)`, **claim before locking availability**, and the repeat returns the original booking.

## Follow-up questions

- **The partner doesn't support idempotency keys?** Pass your own reference as a unique id on their side if possible; otherwise only query status, never resend.
- **Trap:** "A timeout is a failure, just resend." That's how you charge a customer twice.

::::deep[A process for the UNKNOWN state]
`UNKNOWN` must not be left for the user to click again. A periodic job **queries the status** on the other side by your reference, moves it to `SUCCESS`/`FAILED` once there's an answer, and after N inconclusive attempts hands it to **reconciliation** (comparing end-of-day transaction files). The user sees "processing" and gets notified when the result arrives.
::::
