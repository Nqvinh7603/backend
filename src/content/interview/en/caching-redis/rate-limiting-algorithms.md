---
title: "How do the rate limiting algorithms fixed window, sliding window, token bucket and leaky bucket differ?"
level: mid
access: free
order: 420
subtopic: redis-patterns
tags: [rate-limiting, algorithms]
posts: [rate-limiting-thuat-toan-va-redis]
related: [redis-distributed-rate-limiter]
quiz:
  question: "A fixed window allows 100 requests/minute. A client sends 100 requests at 00:59 and 100 at 01:00. What happens?"
  options:
    - "The second 100 are blocked for exceeding 100 in one minute"
    - "Only 50 of each burst pass because the limit is spread evenly"
    - "All 200 pass, because the two bursts fall into different windows"
    - "The second burst is queued and drained evenly over time"
  answer: 2
  why: "A fixed window counts per fixed window, so 200 requests in 2 seconds are valid at the boundary. Sliding windows smooth the boundary; draining evenly is what a leaky bucket does."
---

## Short answer

The four algorithms differ in how they treat **bursts**: **fixed window** is simple but allows **double the limit at the boundary**, **sliding window** smooths the boundary, **token bucket** allows bursts up to the bucket capacity, **leaky bucket** drains at a **fixed rate**.

```mermaid
flowchart TD
  Q{"What about bursts?"} -->|"allow short bursts"| TB["Token bucket"]
  Q -->|"steady output rate"| LB["Leaky bucket"]
  Q -->|"accurate and cheap"| SW["Sliding window counter"]
  Q -->|"simplest possible"| FW["Fixed window,<br/>double at boundary"]
```

**3 points to say:**

1. **Fixed window** breaks at the boundary: 100 req at 00:59 and 100 at 01:00 is **200 requests in 2 seconds**, all allowed.
2. **Sliding window counter** needs only **two counters** and approximates well; **sliding log** is exact but memory grows with the request count.
3. **Token bucket** allows bursts and needs no timer (Guava, Bucket4j); use **leaky bucket** when the backend needs a **steady flow**.

## 1. Where does the fixed window fail?

A limit of 100 req/minute: send 100 requests at 00:59 and 100 at 01:00, **200 requests in 2 seconds**, all allowed. Every client also resets at the top of the minute, creating "waves".

## 2. How do the algorithms compare?

| Algorithm | Memory per key | Burst | Accuracy |
|---|---|---|---|
| Fixed window | 1 counter | 2× at boundaries | Low |
| Sliding log (ZSET of timestamps) | Per request | No | Exact |
| Sliding window counter | 2 counters | Little | Good approximation |
| Token bucket | tokens + lastRefill | Yes, up to capacity | Good |
| Leaky bucket | Queue / water level | No | Good |

## 3. How are the sliding counter and token bucket computed?

```text
Sliding window counter: count = current + previous × (1 − elapsed / window)
Token bucket:           tokens = min(cap, tokens + (now − last) × rate)
                        allow if tokens ≥ 1, then subtract 1
```

- The sliding counter needs only two counters; Cloudflare reported very small error with it.
- The token bucket **needs no timer**, it recomputes on each request. It's the model behind Guava `RateLimiter`, Bucket4j and AWS API Gateway.

## 4. Token bucket or leaky bucket?

- **Leaky bucket**: when the downstream needs **an even flow**, e.g. a partner API with a hard limit.
- **Token bucket**: a public API that wants to **allow users short bursts**.

## Follow-up questions

- **What do you return when blocked?** HTTP 429 with `Retry-After` and `RateLimit-*` headers.
- **What do you key the limit on?** User id, API key, IP; in several tiers (global, per tenant, per endpoint).
- **What is rate limiting for?** Blocking brute force and bots, preventing **noisy neighbours** (one client eating everyone else's resources), capping spend on paid APIs (SMS, LLMs), and tiered plans (Free 60 req/min, Pro 1,000).
- **Trap:** "Token bucket and leaky bucket are the same." The token bucket allows bursts; the leaky bucket forces a constant output rate.

::::deep[Picking the algorithm for a concrete problem]
| Problem | Algorithm | Why |
|---|---|---|
| Search suggestions, fast typing at 5–10 req/s | Token bucket | Allows short bursts, blocks sustained ones |
| Forwarding to a payment gateway capped at 50 TPS | Leaky bucket (a queue) | Even output rate, the backend isn't hammered |
| OTP: at most 3 messages per 5 minutes per number | Fixed window or sliding log | Small numbers, easy to explain to users |
| At most 5 failed logins in any 15 minutes | Sliding log (ZSET) | Needs precision, few events per key |
| A 10,000 req/hour quota for millions of API keys | Sliding window counter | Two counters per key, small memory |
::::
