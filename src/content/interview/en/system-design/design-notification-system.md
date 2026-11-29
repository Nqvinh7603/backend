---
title: "Design a notification system for 16 million messages a day over push, SMS and email?"
level: senior
access: pro
order: 570
subtopic: classic-designs
tags: [classic-design, notification, queue, idempotency]
posts: [thiet-ke-he-thong-thong-bao]
related: [overload-protection-traffic-spike, handling-technical-disagreement]
---

## Short answer

Business services **don't call providers directly** (SendGrid, APNs, SMS gateways); they call a stateless **Notification API** that deduplicates, checks user preferences, rate-limits, applies quiet hours, logs `PENDING`, and pushes into **queues per channel and priority**. Workers send within provider quotas, retry transient errors, and park exhausted ones in a **DLQ**. **At-least-once + an idempotency key** so nobody gets it twice.

## 1. Estimates

| Quantity | Number |
|---|---|
| Average | 16 million/day ≈ 185 messages/s |
| Campaign peak | ~2,800 messages/s |
| Logs | ~1.5 KB/message ≈ 24 GB/day |

## 2. What's the flow, and why not call providers directly?

```text
order-service → outbox → Notification API → Kafka (otp | transactional | marketing) × channel
  → worker → provider → delivered/bounced webhook
```

- A slow or dead provider would **slow down or break checkout**.
- Retry logic, templates, preferences and limits would be **duplicated in every service**.
- **An OTP never queues behind 5 million promo messages**: separate topics by priority.

## 3. Which errors do you retry?

| Error | Handling |
|---|---|
| Timeout, 5xx, 429 | Retry with backoff + jitter, honour `Retry-After` |
| 400 bad format, expired device token, blocked number | No retry; mark failed, remove the token |
| Retries exhausted | DLQ, alert |

## 4. How do you avoid sending an OTP twice?

- An idempotency key from the business event: `otp:{request_id}`, **`SET NX`** before sending.
- OTPs have a TTL; expired messages still in the queue are **dropped**.

## 5. Rate limits and quiet hours?

- "3 promos per day": `INCR` a `user:day` counter in Redis before enqueueing.
- "Nothing after 10 p.m.": in **the user's time zone**; out-of-hours messages are **delayed** (delayed queue), not dropped.
- Applies to marketing only, **never to OTPs**.

## Summary

- A Notification API sits between business services and providers.
- Separate queues per channel and priority.
- Retry transient errors, not permanent ones; DLQ when retries run out.
- At-least-once + idempotency key; frequency limits for marketing only.

## Follow-up questions

- **What's a worker?** A stateless consumer reading the queue, scaled by lag.
- **The SMS provider dies?** The circuit breaker opens, weighted routing shifts to a backup provider, switchable at runtime.
- **Trap:** "Exactly-once with an external provider." It doesn't exist; only at-least-once plus dedup.

::::deep[A campaign sent by mistake, and the metrics to watch]
- **Wrong campaign**: an emergency stop per `campaign_id` makes workers drop the campaign's remaining queued messages; then send a correction to those who received it.
- **Metrics**: lag per topic, time from receipt to send, error rate by code and by provider, DLQ volume.
::::
