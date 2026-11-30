---
title: "How do webhooks differ from polling, and how should a webhook handler handle duplicates, forgery and reordering?"
level: mid
access: pro
order: 520
subtopic: integrations
tags: [webhook, integration, idempotency, security]
posts: [tich-hop-api-ben-thu-ba]
related: [payment-ipn-vs-return-url, idempotency-distributed-systems, third-party-api-integration-adapter, webhook-replay-protection-secret-rotation]
---

## Short answer

A **webhook** is a third party calling your endpoint when something happens; **polling** is you asking them periodically. Webhooks are fast and save requests but can be **lost, duplicated, or out of order**, so use webhooks as **the main path** and polling as **the safety net**. The handler must **verify the signature on the raw body**, block replays, **dedupe by event id**, store then return 2xx fast, and only let the **state machine move forward**.

## 1. Why must the handler be idempotent?

- Senders deliver **at-least-once**: no valid response in time and they resend (a VNPay-style gateway resends **about 10 times in 5 minutes**).
- Sometimes **two copies arrive at once**.
- Without idempotency you credit money twice, decrement stock twice.

## 2. Endpoint protection checklist?

- Verify the signature on **the raw body**, compare in **constant time**, and sign a **timestamp** to block replays. Nonces, the time window and secret rotation are in [Preventing webhook replay and rotating secrets](/en/interview/security/webhook-replay-protection-secret-rotation/).
- **Dedupe by event id** with a unique constraint.
- Source-IP filtering is only **an extra layer**.
- **Store the raw payload, return 2xx fast**, process asynchronously.
- Return **the exact codes from the docs**, because they decide whether the sender retries.

## 3. `refunded` arrives before `succeeded`?

Don't apply in arrival order; move state with a conditional UPDATE:

```sql
UPDATE payment SET status = 'REFUNDED', version = version + 1
WHERE id = ? AND status IN ('SUCCEEDED', 'PENDING');
```

- A stale event arriving later (`succeeded` when already `REFUNDED`) is **ignored**, not written over.
- An event that doesn't fit the current state is **a signal**: call the provider's API for the latest state and apply it through the same update function.

## Summary

- Webhooks as the main path, polling/reconciliation as the safety net.
- Signature on the raw body, timestamp, dedupe by event id.
- Store raw, return 2xx fast, process later.
- The state machine only moves forward; on mismatch, ask the provider.

## Follow-up questions

- **Your webhook endpoint is down for an hour?** They retry a limited number of times; polling/reconciliation fills the gap.
- **The handler is slow because of business logic?** Separate receiving (write to an inbox) from processing (a worker), so the handler never waits on business logic.
- **Trap:** "Webhooks are ordered and arrive exactly once." Almost no provider promises that.

::::deep[Why sign over the raw body]
The signature is computed over **the exact bytes** the sender sent. If the framework parses the JSON into an object and you reserialise it to check, field order, whitespace, Unicode escaping or float formatting can differ by a byte, and the signature fails even though the data is fine. Read the raw body (e.g. `@RequestBody byte[]` or `String`), verify, then parse. Storing the raw payload also helps investigation and replay later.
::::
