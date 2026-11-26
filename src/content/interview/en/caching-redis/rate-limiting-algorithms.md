---
title: "How do the rate limiting algorithms fixed window, sliding window, token bucket and leaky bucket differ?"
level: mid
access: free
order: 130
tags: [rate-limiting, algorithms]
posts: [rate-limiting-thuat-toan-va-redis]
related: [redis-distributed-rate-limiter]
---

## Short answer

Fixed window counts requests in fixed slots; it is simple but allows twice the limit around a window boundary. Sliding window log/counter smooths out the boundary. Token bucket refills tokens at a steady rate and allows bursts up to the bucket capacity. Leaky bucket drains requests at a fixed rate, flattening traffic but allowing no bursts.

## Deep dive

### The fixed-window problem

Limit 100 req/minute: a client sends 100 requests at 00:59 and 100 at 01:00, i.e. 200 requests in 2 seconds, all allowed. Every client also resets at the top of the minute, which creates waves.

### Comparison

| Algorithm | Memory / key | Burst | Accuracy |
|---|---|---|---|
| Fixed window | 1 counter | 2× at the edge | Low |
| Sliding log (ZSET of timestamps) | O(requests) | None | Exact |
| Sliding window counter | 2 counters | Small | Good approximation |
| Token bucket | tokens + lastRefill | Yes, up to capacity | Good |
| Leaky bucket | queue / water level | No, fixed outflow | Good |

The sliding window counter estimates `count = current + previous × (1 − elapsed/window)`. Cloudflare reported a very small error with this approach using only two counters.

Token bucket: each request takes 1 token; tokens refill at `rate` per second up to `capacity`. No timer is needed; you recompute on each request: `tokens = min(cap, tokens + (now − last) × rate)`. This is the model behind Guava `RateLimiter`, Bucket4j and AWS API Gateway.

Leaky bucket fits when the downstream needs a steady flow (calling a partner API with a hard limit); token bucket fits a public API where you want to allow short user bursts.

## Tips & follow-ups

- Say what you return when blocking: HTTP 429 with `Retry-After` and `RateLimit-*` headers.
- Follow-up: limit by what key? User id, API key, IP; in layers (global, per tenant, per endpoint).
- Senior point: pick the algorithm by the burst behaviour you want, then choose the implementation.
- **Common misconception:** token bucket and leaky bucket are the same. Token bucket allows bursts; leaky bucket enforces a constant outflow.
