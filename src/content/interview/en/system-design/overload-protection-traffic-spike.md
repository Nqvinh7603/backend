---
title: "Traffic will jump 10x for a sale. How do you prepare and protect against overload?"
level: senior
access: pro
order: 460
subtopic: scale-reliability
tags: [scalability, resilience, load-shedding]
posts: [nguyen-tac-scalability-performance-availability, giai-quyet-van-de-va-trade-off]
related: [availability-99-5-to-99-95, slow-service-optimization-order, scale-up-vs-scale-out]
quiz:
  question: "A sale is expected to push traffic 10× at midnight. For capacity, what should you do beforehand?"
  options:
    - "Let autoscaling add instances when the traffic arrives"
    - "Load test at 10–15×, pre-scale and warm caches before go time"
    - "Ship new features right before the sale to make it in time"
    - "Turn off rate limiting so no customer gets rejected"
  answer: 1
  why: "Autoscaling takes minutes to add machines while sale traffic jumps in seconds, so scale ahead. Load testing with real data finds the bottleneck before customers do."
---

## Short answer

**Before the event**: load test, **scale ahead of time**, warm caches, prepare a degradation plan. **During the event**: rate limits, queues, **load shedding** that protects checkout, non-essential features switched off. Goal: **slow down or reject some traffic, never fall over entirely**.

```mermaid
flowchart TD
  A["Estimate peak per flow"] --> B["Load test at 10–15×"]
  B --> C["Pre-scale, warm caches,<br/>freeze deploys"]
  C --> D["During event:<br/>rate limit, queue"]
  D --> E["Load shedding,<br/>checkout first"]
```

**3 points to say:**

1. Load test at **10–15×** with real data to find the bottleneck; **pre-scale** (don't wait for autoscaling), warm caches, **freeze deploys**.
2. Rate limits, a waiting room, **load shedding**, a dedicated **bulkhead** for payments, non-essential features off via feature flags.
3. Decrement stock **atomically in Redis**, write orders through a queue with reconciliation; **rejecting some beats crashing entirely**.

## 1. What goes into preparation?

- **Split the flows**: browsing (reads, cacheable), cart, ordering, payment (writes, must be correct).
- **Load test with real data** and find the first bottleneck: usually the DB, the connection pool, or a third party (a payment gateway with a quota).
- **Pre-scale** instances and the DB, add partitions/consumers, a CDN for images and static pages, **freeze deploys**.

## 2. How do you protect against overload?

| Technique | Effect |
|---|---|
| Rate limit (token bucket per user/IP) | Stops bots and frantic clicking |
| Waiting room / queue | Turns a demand spike into a steady processing rate |
| Load shedding | Returns 429/503 early for less important requests when CPU/latency crosses a threshold |
| Timeout + circuit breaker | A slow dependency can't drain the threads |
| Degradation | Switch off recommendations, reviews, real-time exact stock counts |
| Bulkhead | A separate pool for payments that reads can't consume |

## 3. Flash-sale inventory?

- Decrement in **Redis with an atomic command** (`DECR` or a Lua script).
- Write orders **asynchronously through a queue**, **reconciled** with the DB.
- Better to show "sold out" wrongly for a few seconds than to **oversell**.

## 4. What if an incident is already under way?

**Limit the damage first** (roll back, switch off flags, block traffic), analyse later.

## Follow-up questions

- **Is autoscaling enough?** No: JVM startup and warm-up take minutes, the peak arrives in seconds.
- **What's a retry storm?** Clients retrying without jitter can triple the load right when the system is weakest.
- **Trap:** "An unbounded queue means no lost requests." An unbounded queue just turns overload into unbounded latency and OOM.

::::deep[How load shedding picks what to drop]
Tag each request with a priority (header or by route): payment > ordering > cart > browsing > recommendations. When an overload signal crosses its threshold (p99 latency, queue length, CPU), drop from the lowest priority up, and **drop early at the entrance** (gateway) so no resources are wasted on half-done work. Dropped requests get 503 with `Retry-After` so clients back off instead of retrying immediately.
::::
