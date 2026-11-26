---
title: "Traffic will jump 10x for a sale. How do you prepare and protect against overload?"
level: senior
access: pro
order: 140
tags: [scalability, resilience, load-shedding]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [availability-99-5-to-99-95, slow-service-optimization-order, scale-up-vs-scale-out]
---

## Short answer

Before the event: estimate peak per flow, load test at 10–15× to find bottlenecks, pre-scale (don't rely on autoscaling), warm caches and prepare a degradation plan. During the event: protect the system with rate limiting, queues to smooth load, load shedding that prioritises critical flows (payment) and feature flags to switch off extras. The goal is to slow down or reject some requests, not to collapse entirely.

## Deep dive

**Preparation:**

- Identify flows: browsing products (read, cacheable), cart, ordering, payment (write, must be correct).
- Load test with realistic data and find the first bottleneck: usually the database, a connection pool or a third party (payment gateways have quotas).
- Pre-scale instances and the database, add partitions/consumers, put images and static pages on a CDN, freeze deployments.

**Protection under overload:**

| Technique | Effect |
|---|---|
| Rate limiting (token bucket per user/IP) | Stops bots and button mashers |
| Waiting room / queue | Turns a burst into a steady processing rate |
| Load shedding | Return 429/503 early for low-priority requests when CPU/latency exceed thresholds |
| Timeout + circuit breaker | A slow dependency can't drain the threads |
| Degradation | Turn off recommendations, reviews, real-time exact stock counts |
| Bulkhead | Separate pool for payment so reads can't starve it |

Flash-sale inventory: decrement in Redis atomically (`DECR` or a Lua script), then write orders asynchronously through a queue and reconcile with the DB.

During a live incident: mitigate first (rollback, flip flags, block traffic), analyse later.

## Tips & follow-ups

- Senior signal: retry storms. Clients retrying without jitter can triple load exactly when the system is weakest.
- Follow-up: "Isn't autoscaling enough?" No: JVM startup and warm-up take minutes, the spike arrives in seconds.
- State priorities: better to show "sold out" a few seconds wrong than to oversell stock.
- **Common misconception:** an unbounded queue means no lost requests. An unbounded queue just turns overload into unbounded latency and OOM.
