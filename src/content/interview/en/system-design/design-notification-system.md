---
title: "Design a notification system for 16 million messages a day over push, SMS and email?"
level: senior
access: pro
order: 230
tags: [classic-design, notification, queue, idempotency]
posts: [thiet-ke-he-thong-thong-bao]
related: [overload-protection-traffic-spike, resolve-kafka-vs-rabbitmq-disagreement]
---

## Short answer

Business services don't call providers (SendGrid, APNs, SMS gateways) directly; they call a stateless Notification API that dedups, checks user preferences, rate limits, applies quiet hours, logs `PENDING` and pushes to separate queues per channel and priority. Per-channel workers send within provider quotas, retry transient errors with backoff, move exhausted ones to a DLQ, and webhooks update delivery status. At-least-once plus an idempotency key ensures users don't get a message twice.

## Deep dive

**Estimates:** 16 million/day ≈ 185 messages/s on average, peak ~2,800/s during campaigns; logs ~1.5 KB/message ≈ 24 GB/day.

**Flow:** `order-service` → outbox → Notification API → Kafka topics `otp`, `transactional`, `marketing` × channel → workers → provider → delivered/bounced webhook.

**Why not call the provider directly:** a slow or dead provider would slow or break checkout; retry logic, templates, preferences and limits would be duplicated in every service.

**Retry or not:**

| Error | Handling |
|---|---|
| Timeout, 5xx, 429 | Retry with backoff + jitter, honour `Retry-After` |
| 400 bad format, expired device token, blocked number | No retry; mark failed, remove token |
| Retries exhausted | DLQ, alert |

**No duplicate OTPs:** a business idempotency key (`otp:{request_id}`), `SET NX` before sending; OTPs have a TTL and expired ones in the queue are dropped.

**Max 3 promotions/day, none after 10 p.m.:** a Redis `INCR` counter per `user:date` checked before enqueueing; quiet hours in the user's time zone, with out-of-hours messages deferred (delayed queue) rather than dropped. Applies to marketing only, never OTP.

**Primary SMS provider dies:** the circuit breaker opens and weighted routing shifts traffic to the backup, changeable at runtime. **Campaign sent with wrong content:** a kill switch per `campaign_id` makes workers discard remaining queued messages, then send a correction to those already reached.

## Tips & follow-ups

- Senior signal: isolate by channel and priority; an OTP never waits behind 5 million promotions.
- Follow-up: "What is a worker?" A stateless consumer reading the queue, scaled by lag.
- Metrics: lag per topic, accept-to-send latency, error rate per code and provider.
- **Common misconception:** exactly-once with an external provider. It doesn't exist; you get at-least-once plus dedup.
