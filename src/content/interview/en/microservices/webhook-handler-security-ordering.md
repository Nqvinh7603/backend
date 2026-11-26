---
title: "How do webhooks differ from polling, and how should a webhook handler handle duplicates, forgery and reordering?"
level: mid
access: pro
order: 120
tags: [webhook, integration, idempotency, security]
posts: [tich-hop-api-ben-thu-ba]
related: [payment-ipn-vs-return-url, idempotency-distributed-systems, third-party-api-integration-adapter]
---

## Short answer

With a webhook the third party calls your endpoint when something happens; with polling you ask them periodically. Webhooks are fast and cheap but can be lost, duplicated or out of order, so use webhooks as the main path and polling as a safety net. The handler must verify the signature over the raw body, block replays, dedupe by event id, store and return 2xx quickly, and only let the state machine move forward.

## Deep dive

### Why it must be idempotent

Senders deliver at-least-once: no timely valid response means a resend (VNPay-style gateways retry about 10 times within 5 minutes), sometimes two copies arrive at once. A non-idempotent handler credits money twice or decrements stock twice.

### Endpoint protection checklist

- Verify the HMAC or digital signature over the **raw body** (parsing and re-serialising changes the bytes), compare in constant time.
- Keep a timestamp inside the signed payload and reject anything older than ~5 minutes; dedupe by event id with a unique constraint.
- Source IP allow-listing is only an extra layer.
- Store raw, return 2xx fast, process asynchronously.
- Return the exact codes the provider documents, because they decide whether it retries.

### `refunded` arrives before `succeeded`

Don't apply events in arrival order. Transition with a conditional UPDATE:

```sql
UPDATE payment SET status = 'REFUNDED', version = version + 1
WHERE id = ? AND status IN ('SUCCEEDED', 'PENDING');
```

A stale event arriving later (`succeeded` when already `REFUNDED`) is ignored rather than overwriting. When an event doesn't match the current state, treat it as a signal: call the provider's API for the latest state and apply it through the same update function.

## Tips & follow-ups

- Follow-up: "Your webhook endpoint is down for an hour, then what?" → they retry for a limited time; polling/reconciliation jobs fill the gap.
- Senior angle: separate receiving (write to an inbox) from processing (worker) so the handler is never slowed by business logic.
- Keep every raw event for investigation and replay.
- **Common misconception:** webhooks are ordered and delivered once. Almost no provider guarantees either.
