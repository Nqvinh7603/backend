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

A **webhook** is a third party calling your endpoint when something happens; it may be **lost, duplicated or out of order**. The handler **checks the signature**, **dedups by event id**, replies 2xx fast, and status **only moves forward**.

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

## 1. Why must the handler dedup?

Like a courier: if nobody signs, they come back and deliver again, and sometimes two couriers show up together.

- If the sender doesn't get a valid reply in time, it **resends** (how often and how far apart depends on the gateway).
- Without dedup you credit money twice and deduct stock twice.

## 2. Endpoint protection checklist?

- Check the signature on the **raw body** (before parsing), compare in constant time, include a **timestamp** to block replays of old copies.
- **Dedup by event id** with a unique constraint.
- **Store raw, return 2xx fast**, process in a worker.
- Source-IP filtering is only an extra layer.

## 3. `refunded` arrives before `succeeded`?

Don't apply in arrival order; change status with a conditional UPDATE:

```sql
UPDATE payment SET status = 'REFUNDED', version = version + 1
WHERE id = ? AND status IN ('SUCCEEDED', 'PENDING');
```

- `succeeded` arriving after `REFUNDED` is **ignored** and can't move status backwards.
- An event that doesn't fit the current state means **ask the provider** again. Returning 500 won't make them resend in order.

## Follow-up questions

- **Endpoint down for an hour?** They retry a limited number of times; polling and reconciliation fill the gap.
- **Handler slow due to business logic?** Split receiving (write to an inbox) from processing (worker); the handler never waits on business logic.
- **Trap:** "Webhooks arrive in order and exactly once." Almost no provider promises that.
