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
    - "Load test at 10–15×, pre-scale and warm caches before the sale opens"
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

Before the event, load test, pre-scale and warm the caches. During it, rate limit, queue, and reject less important requests so the whole system doesn't go down.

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

## 1. Load test at 10–15× and scale up before the sale opens

If checkout normally takes 200 QPS, the sale may push it to 2,000. Load test at 2,000–3,000 QPS with realistic data to find the first component that overloads, usually the DB or the payment gateway.

Before the sale opens, add instances and DB capacity, fill the cache and freeze deploys. Autoscaling takes minutes to add machines, while sale traffic jumps in seconds.

## 2. Rate limiting, waiting room, load shedding and bulkheads

Rate limiting sits at the edge and stops bots and people who keep clicking. A waiting room holds customers in line and lets them in at a rate the system can take.

If the service is still overloaded, load shedding returns 503 right away for less important requests, such as product recommendations. A bulkhead gives payments their own pool, so another slow API can't use up their connections.

## 3. Decrement flash-sale stock with an atomic Redis command

Two requests both read "1 left", both subtract, and you have oversold. `DECR` reads and subtracts in one step: a negative result means sold out. To check the quantity before subtracting, use a Lua script.

After a successful decrement, put the order on a queue for the DB, with a job that reconciles the two. Wrongly showing "sold out" for a few seconds is still better than cancelling orders you already sold.

## Follow-up questions

- **What is a retry storm?** Failed clients all retry at once, without backoff and jitter, adding load just when the system is weak.
- **What comes first during an incident?** Limit the damage (rollback, turn off flags), then look for the cause.
- **Trap:** Turn off rate limiting so nobody is refused, and every request times out together. No one can buy anything.
