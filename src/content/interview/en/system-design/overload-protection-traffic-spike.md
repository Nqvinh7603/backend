---
status: hidden
title: "Traffic will jump 10x for a sale. How do you prepare and protect against overload?"
level: senior
access: pro
order: 460
subtopic: scale-reliability
tier: extended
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
  wrong:
    - "Autoscaling takes minutes to add machines, while sale traffic jumps in seconds. By then the system is already overloaded."
    - "Deploying just before adds failure risk at the busiest moment. Teams usually freeze changes before a big event."
    - "Without rate limiting an overload fails every customer. Rejecting some is what keeps the rest served."
---

## Short answer

**Before the event**: load test, **pre-scale**, warm caches. **During it**: rate limits, queues, **load shedding** that favours payments, turn off extras. Goal: **reject some, never collapse entirely**.

```mermaid
flowchart TD
  A["Estimate peak per flow"] --> B["Load test at 10–15×"]
  B --> C["Pre-scale, warm caches,<br/>freeze deploys"]
  C --> D["During event:<br/>rate limit, queue"]
  D --> E["Load shedding,<br/>checkout first"]
```


**3 points to say:**

1. Load test at 10–15×, pre-scale.
2. Load shedding, a bulkhead for payments.
3. Atomic stock decrements in Redis.

## 1. What does preparation include?

Like preparing a wedding: book enough tables in advance, don't wait for guests to arrive before borrowing chairs.

- **Load test with real data** at 10–15×, finding the first bottleneck (usually the DB or payment gateway).
- **Pre-scale** instances and DB, warm caches, **freeze deploys**.

Autoscaling takes minutes; sale traffic spikes in seconds.

## 2. What protects you under overload?

| Technique | Effect |
|---|---|
| Rate limiting | Stops bots and button mashers |
| Waiting room | Smooths sudden demand into a steady rate |
| Load shedding | Returns 503 early for less important requests |
| Bulkhead | A separate pool for payments |

## 3. Flash-sale stock?

- Decrement in Redis with an **atomic command** (`DECR` or Lua).
- Write orders **through a queue**, with **reconciliation** against the DB.
- Better to show sold out wrongly for a few seconds than to **oversell**.

## Follow-up questions

- **What is a retry storm?** Clients retrying without jitter multiply load exactly when the system is weakest.
- **An incident is underway?** Limit damage first (rollback, flip flags), analyse later.
- **Trap:** "Turn off rate limits so no customer is refused." Without limits everything collapses and you lose everyone.
