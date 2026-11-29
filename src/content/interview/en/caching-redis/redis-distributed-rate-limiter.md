---
title: "How would you design a Redis-backed distributed rate limiter for an API gateway at hundreds of thousands of requests per second?"
level: senior
access: pro
order: 450
subtopic: redis-patterns
tags: [rate-limiting, redis, system-design]
posts: [rate-limiting-thuat-toan-va-redis]
related: [rate-limiting-algorithms, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
---

## Short answer

Keep limit state in **Redis** and update it with **one atomic Lua script** (token bucket or sliding window counter), never `GET` then `SET`, since two gateways reading the same value both let the request through. **Shard by the limit key** on Redis Cluster, set **very short timeouts**, and decide **fail-open or fail-closed** when Redis errors. At large scale or across regions, combine **local counting** in each gateway with periodic syncing.

## 1. What does a Lua token bucket look like?

```lua
local cap, rate, now = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local b = redis.call('HMGET', KEYS[1], 't', 'ts')
local t = tonumber(b[1]) or cap
local ts = tonumber(b[2]) or now
t = math.min(cap, t + (now - ts) * rate / 1000)
local ok = t >= 1
if ok then t = t - 1 end
redis.call('HSET', KEYS[1], 't', t, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000))
return ok and 1 or 0
```

Take `now` from `redis.call('TIME')`, or accept small clock skew between gateways.

## 2. What about 200K requests per second?

One Redis node handles about 100K+ small Lua calls per second, so you need **a multi-shard cluster**; keys like `rl:{apiKey}` spread well.

- **Pipelining**, persistent connections.
- Huge tenants: hand each gateway **a "batch of tokens"** (ask for 100 at a time) instead of asking per request.

## 3. What if slow Redis raises p99?

| Measure | Detail |
|---|---|
| Short timeout | 5–10 ms |
| Fail-open | Ordinary APIs: protect the user experience |
| Fail-closed | Sensitive endpoints: login, OTP |
| Circuit breaker + local limiter | Bucket4j/Guava with a limit ≈ total / number of gateways |

## 4. What about multiple regions?

Calling Redis across regions adds **50–150 ms**: unacceptable. Each region keeps its own limit (**quota split by traffic share**), synced asynchronously, accepting a slight overshoot for a few seconds.

## Summary

- State in Redis, updated by one atomic Lua script.
- Shard by limit key; pipeline; token batches for big tenants.
- Short timeouts; fail-open or fail-closed per endpoint.
- A local limiter as a fallback.
- Multiple regions: a quota per region.

## Follow-up questions

- **Is the limit protecting the system or billing?** Billing needs more accuracy and durable counting.
- **Accuracy or availability?** The rate limiter mustn't become a single point of failure; return 429 with `Retry-After` and log blocked tenants to tune quotas.
- **Trap:** "`INCR` then `EXPIRE` as two commands is enough." A crash between them leaves a counter that never expires.
