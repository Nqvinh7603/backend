---
title: "How would you design a Redis-backed distributed rate limiter for an API gateway at hundreds of thousands of requests per second?"
level: senior
access: pro
order: 200
tags: [rate-limiting, redis, system-design]
posts: [rate-limiting-thuat-toan-va-redis]
related: [rate-limiting-algorithms, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
---

## Short answer

Keep limit state in Redis and update it with one atomic Lua script (token bucket or sliding window counter), never `GET` then `SET`, because two gateways reading the same value will both let traffic through. Shard by limit key on Redis Cluster, use very short timeouts, and decide fail-open vs fail-closed for when Redis errors. At large scale or across regions, combine local counting on each gateway with periodic sync so Redis is not on the hot path of every request.

## Deep dive

### Atomic via Lua (token bucket)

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

Take `now` from `redis.call('TIME')` or accept small clock skew between gateways.

### 200K requests/s

One Redis node handles roughly 100K+ small Lua calls per second, so you need a multi-shard cluster; keys like `rl:{apiKey}` spread well. To reduce load: pipelining, warm connections, and for huge tenants hand each gateway a "batch of tokens" (ask for 100 at a time) instead of asking per request.

### When slow Redis raises p99

5–10 ms timeouts; on timeout fail open for normal APIs (protect user experience) and fail closed for sensitive endpoints (login, OTP). Add a circuit breaker and a local limiter (Bucket4j/Guava) as a fallback with a limit ≈ total / number of gateways.

### Multiple regions

Calling Redis cross-region adds 50–150 ms, which is unacceptable. Each region keeps its own limit (split the quota by traffic share) and syncs asynchronously; accept slight overshoot for a few seconds.

## Tips & follow-ups

- Ask back: is the limit for protection or for billing? Billing needs more accuracy and durable counting.
- Senior point: the rate limiter must not become a single point of failure; perfect accuracy is rarely worth more than availability.
- Return 429 with `Retry-After` and log throttled tenants to tune quotas.
- **Common misconception:** `INCR` followed by a separate `EXPIRE` is enough. A crash between them leaves a counter that never expires.
