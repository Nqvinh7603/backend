---
title: "How do the rate limiting algorithms fixed window, sliding window, token bucket and leaky bucket differ?"
level: mid
access: pro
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
  wrong:
    - "A fixed window does not look at the last 60 seconds. It counts per clock minute, and 01:00 starts a new counter at 0."
    - "The counter just adds up to 100 within the window; it does not split the limit by burst or by second."
    - "Queuing and draining evenly is leaky bucket. A fixed window only passes or blocks; it holds nothing back."
---

## Short answer

The four algorithms differ in how they treat **bursts**: **fixed window** is simple but **doubles at the boundary**, **sliding window** smooths the boundary, **token bucket** allows short bursts, **leaky bucket** drains at an **even** rate.

```mermaid
flowchart TD
  Q{"What about bursts?"} -->|"allow short bursts"| TB["Token bucket"]
  Q -->|"even output"| LB["Leaky bucket"]
  Q -->|"accurate and cheap"| SW["Sliding window counter"]
  Q -->|"simplest"| FW["Fixed window"]
```

**3 points to say:**

1. Fixed window lets double through at the boundary.
2. A sliding window counter needs only two counters.
3. Token bucket allows bursts; leaky bucket forces an even rate.

## 1. Where does fixed window go wrong?

Like a monthly pass counted by the calendar: use it all at the end of this month, then use it all again at the start of next month.

With 100 requests/minute: 100 at 00:59 and 100 at 01:00 is **200 requests in 2 seconds**, all allowed.

## 2. How do the algorithms compare?

| Algorithm | Memory per key | Burst |
|---|---|---|
| Fixed window | 1 counter | double at the boundary |
| Sliding log | per request | no |
| Sliding window counter | 2 counters | small |
| Token bucket | tokens + last refill | yes, up to capacity |
| Leaky bucket | a queue | no |

## 3. How does token bucket compute?

```text
tokens = min(cap, tokens + (now − last) × rate)
allow if tokens ≥ 1, then subtract 1
```

No timer needed; it recalculates only when a request arrives. Guava `RateLimiter` and Bucket4j use this model.

## Follow-up questions

- **What do you return when blocked?** HTTP 429 with `Retry-After`.
- **Which key do you limit by?** User id, API key, IP; possibly in layers (global, per customer, per endpoint).
- **Trap:** "Token bucket and leaky bucket are the same." Token bucket allows bursts; leaky bucket forces a constant output rate.
