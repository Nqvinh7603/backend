---
title: "A create-transaction API call timed out: do you resend, and how do you claim idempotency keys around external calls?"
level: senior
access: max
order: 340
subtopic: resilience
tier: extended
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
  wrong:
    - "A timeout only means no reply came. The provider may have charged already, and a resend charges again."
    - "Reporting failure without knowing the outcome makes the customer pay again while the first charge may have gone through."
    - "A new reference loses track of the old charge. If that one succeeded, the customer paid for a cancelled order."
---

## Short answer

A timeout means the result is unknown: the other side may already have finished. Resend only with an idempotency key. Without one, query the status by your own reference, and if it is still unclear, mark it `UNKNOWN` and leave it to reconciliation.

```mermaid
flowchart TD
  T["External call times out"] --> K["Idempotency key?"]
  K -->|"yes"| R["Resend with the same key"]
  K -->|"no"| Q["Query status by reference"]
  Q -->|"still unclear"| U["UNKNOWN, await reconciliation"]
```

**3 points to say:**

1. A timeout is not a failure.
2. Don't hold a transaction while waiting on HTTP.
3. No key: only query, never resend.

## 1. `Read timed out` doesn't tell you whether money moved

The log shows `SocketTimeoutException: Read timed out` on a call to the payment gateway. The request went out and only the response is missing. The gateway may already have charged the customer, so resending without an idempotency key risks a second charge.

A connect timeout is different: the connection never opened, so the request never left and a retry is safer.

## 2. Store the key before and after the HTTP call in two transactions

Keeping a transaction open while the gateway answers ties up a connection from the pool. So commit the key first, call the gateway, then open a second transaction for the result:

```text
1. INSERT key(status=IN_PROGRESS, locked_until=now()+30s)   -- commit
2. Call the external API with an Idempotency-Key header
3. UPDATE status=COMPLETED, response=...                     -- commit
```

A duplicate that arrives while the key is `IN_PROGRESS` gets `409`. The same key with a different body gets `422`.

If the process dies between steps 2 and 3, the next attempt waits until `locked_until` has passed and continues with the same key. The gateway recognises the key and doesn't charge again. Keep the HTTP timeout under 30 seconds, so the lock can't expire while the first request is still waiting.

## 3. An `UNKNOWN` charge waits for a job to ask the gateway

The screen shows "processing" and disables the pay button. A periodic job queries the gateway by reference and moves the charge to `SUCCESS` or `FAILED`. If it is still unclear after N tries, it goes to end-of-day reconciliation.

## Follow-up questions

- **Partner has no key support?** Send your reference as their unique id if possible; otherwise only query status.
- **What if everything is in one DB?** Claiming the key, changing the data and storing the response in one transaction is enough.
- **Trap:** If you tell the customer "payment failed" on a timeout, they pay again and may be charged twice.
