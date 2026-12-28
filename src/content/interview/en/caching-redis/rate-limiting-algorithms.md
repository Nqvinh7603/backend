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

They differ in how they treat a burst. A fixed window lets double through at the boundary; a sliding window smooths that out. A token bucket allows short bursts, a leaky bucket drains evenly.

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

## 1. Fixed window lets double through at the boundary

The limit is 100 requests per minute. A client sends 100 at 00:59 (minute:second) and 100 more at 01:00. A fixed window keeps one counter per minute and starts from 0 in the new one, so all 200 pass.

## 2. Sliding log and sliding window counter

The exact way is a sliding log: store the time of each request and count those in the last 60 seconds. The higher the limit, the more RAM each key takes.

A sliding window counter keeps only the counts for the previous and current minute and estimates. At 01:15 the 60-second window still covers 75% of the previous minute, so take 75% of that count and add the current one. If the previous minute used all 100, there is room for 25 requests at that point. For most APIs this is good enough.

## 3. Token bucket and leaky bucket

Example: a token bucket of 10 tokens, refilled at 2 per second.

```text
tokens = min(cap, tokens + (now − last) × rate)
allow if tokens ≥ 1, then subtract 1
```

With a full bucket the client can fire 10 requests at once. Empty it, wait 3 seconds, and there are 6 tokens again. No timer is needed, because the sum is done only when a request arrives. Guava `RateLimiter` and Bucket4j use this model.

A leaky bucket queues requests and lets them out at a constant rate. Choose it when the system behind can only take a steady pace.

## Follow-up questions

- **What do you return when blocked?** HTTP 429 with `Retry-After`.
- **Which key do you limit by?** User id, API key, IP; possibly in layers (global, per customer, per endpoint).
- **Trap:** Mixing up token bucket and leaky bucket. Put a token bucket in front of a partner that only takes a steady rate and the burst still gets through and overloads them.
