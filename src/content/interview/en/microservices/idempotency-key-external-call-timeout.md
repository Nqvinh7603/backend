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

**A timeout means "unknown"**: the other side may already have created the transaction. Resend only with an **idempotency key**; without one, **query the status** by your own reference, mark it **`UNKNOWN`** and leave it to **reconciliation**.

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

## 1. Why not just resend?

Like sending money by post and losing the receipt: if you don't know whether it arrived, sending again may pay twice. Ask the post office first.

- **Connect timeout**: the request never left, so retrying is safer.
- **Read timeout**: the request may have been processed; retry only with a key.

## 2. How do you store the key around an external call?

Use **two phases**, never holding a transaction open while waiting on HTTP:

```text
1. INSERT key(status=IN_PROGRESS, locked_until=now()+30s)   -- commit
2. Call the external API with an Idempotency-Key header
3. UPDATE status=COMPLETED, response=...                     -- commit
```

- Duplicate while `IN_PROGRESS`: return `409`. Same key, different body: `422`.
- Process dies between steps 2 and 3: the lease expires so the next try continues; safe because the other side also dedups by key.

## 3. How do you handle `UNKNOWN`?

- The screen shows "processing" and doesn't let the customer pay again.
- A periodic job queries the status and moves it to `SUCCESS` or `FAILED`.
- Still unclear after N tries: send it to end-of-day reconciliation.

## Follow-up questions

- **Partner has no key support?** Send your reference as their unique id if possible; otherwise only query status.
- **What if everything is in one DB?** Claim the key, change data and store the response in **one transaction**.
- **Trap:** "A timeout is a failure, just resend." That is how customers get charged twice.
