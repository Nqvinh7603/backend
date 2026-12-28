---
title: "How do webhooks differ from polling, and how should a webhook handler handle duplicates, forgery and reordering?"
level: mid
access: pro
order: 520
subtopic: integrations
tags: [webhook, integration, idempotency, security]
posts: [tich-hop-api-ben-thu-ba]
related: [payment-ipn-vs-return-url, idempotency-distributed-systems, third-party-api-integration-adapter, webhook-replay-protection-secret-rotation]
quiz:
  question: "A `payment.succeeded` webhook arrives after `payment.refunded` for the same transaction. What should the handler do?"
  options:
    - "Apply them in arrival order, so the order goes back to paid"
    - "Return 500 so the provider resends them in the right order"
    - "Delete the refunded event and replay both by timestamp"
    - "Conditional UPDATE only moves forward; stale events cannot revert it"
  answer: 3
  why: "Webhooks can arrive out of order, so the state machine only moves forward via a conditional UPDATE; for a mismatched event, ask the provider. Returning 500 does not fix the order, it only causes pointless resends."
  wrong:
    - "Arrival order is not the order things happened. Applying it shows a refunded order as paid again."
    - "The provider just resends that same event; it does not reorder anything. A 500 only causes pointless redeliveries."
    - "Refunded is the latest state and already correct; nothing needs deleting. Just stop the older event from moving it back."
---

## Short answer

A webhook is the third party calling you when something happens; polling is you asking them on a schedule. Webhooks are faster but can be lost, duplicated or out of order.

```mermaid
flowchart TD
  W["Webhook arrives"] --> S["Check signature on raw body"]
  S --> D["Dedup by event id"]
  D --> R["Store raw, return 2xx"]
  R --> M["State machine only moves forward"]
  P["Polling, reconciliation"] -->|"safety net"| M
```

**3 points to say:**

1. Polling is the safety net.
2. Signature on the raw body, dedup.
3. Conditional UPDATE, forward only.

## 1. Prevent duplicates with a unique event id

Suppose the handler did its work but replied too slowly. The sender assumed it had failed and sent the event again, and if your code credits money both times, the customer gets it twice.

Put a unique constraint on the event id column. When the second insert hits a duplicate, return 2xx and stop there. To get fewer resends, the handler only stores the raw event and replies; a worker does the business part.

## 2. Verify webhooks by signature and timestamp

The webhook URL is on the internet, so check these before trusting the content:

1. Compute the signature on the raw body. Parsing the JSON and writing it back can change whitespace, and the signature will fail.
2. Compare with a constant-time function such as `MessageDigest.isEqual`.
3. Reject old timestamps, which stops someone from copying a real request and sending it again.

Filtering by source IP is a fine extra, but don't rely on it alone.

## 3. Handle out-of-order events with a conditional UPDATE

The order is `PENDING` when the refund event comes in. This UPDATE lets it go straight to `REFUNDED`:

```sql
UPDATE payment SET status = 'REFUNDED', version = version + 1
WHERE id = ? AND status IN ('SUCCEEDED', 'PENDING');
```

The later `succeeded` may only change a `PENDING` order, so it matches 0 rows and the status doesn't move backwards. When an event doesn't fit, call the provider's API and ask. Returning 500 only makes them resend that same event; the order of arrival stays the same.

## Follow-up questions

- **What if the endpoint is down for an hour?** They resend a limited number of times; polling and reconciliation cover what was lost.
- **You returned 2xx and then the worker failed?** The raw event is already in your DB, so the worker reruns from there without a resend.
- **Trap:** A handler written as if each event arrives once and in order passes every trial run, then credits an order twice in production.
