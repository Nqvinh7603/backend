---
title: "How would you design a Redis-backed distributed rate limiter for an API gateway at hundreds of thousands of requests per second?"
level: senior
access: pro
order: 450
subtopic: redis-patterns
tags: [rate-limiting, redis, system-design]
posts: [rate-limiting-thuat-toan-va-redis]
related: [rate-limiting-algorithms, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
quiz:
  question: "Two gateways both `GET rl:key`, see 1 token left, then each `SET`s the count minus 1. What is the correct fix?"
  options:
    - "Use a pipeline to send `GET` and `SET` in one round-trip"
    - "Combine read, check and decrement in one atomic Lua script"
    - "Read from a replica to take load off the master"
    - "Raise the Redis timeout so the two commands do not overlap"
  answer: 1
  why: "Lua runs atomically on the server, so nothing gets between the read and the write. A pipeline only saves round-trips; another client's commands can still slip in between `GET` and `SET`."
---

## Short answer

Keep the limit state in **Redis**, update it with **one atomic Lua script** (token bucket or sliding window counter), **shard by limit key**, use a **very short timeout**, and decide **fail-open or fail-closed** when Redis fails.

```mermaid
flowchart TD
  G["Gateway gets request"] --> L["Atomic Lua on Redis"]
  L -->|"tokens left"| OK["Allow"]
  L -->|"no tokens"| NO["Reject"]
  G -->|"Redis over 5–10 ms"| F{"Sensitive endpoint?"}
  F -->|"yes: fail-closed"| NO
  F -->|"no: fail-open"| LC["Local limiter"]
```

**3 points to say:**

1. **No `GET` then `SET`**: two gateways reading the same value both let the request through; use **one atomic Lua script**.
2. 200K req/s: **Redis Cluster** sharded on `rl:{apiKey}`, pipelining, and big tenants fetch a **batch of tokens** instead of asking per request.
3. **5–10 ms timeout**; login/OTP **fail closed**, normal APIs fail open; multiple regions get **their own quota each**.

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

## Follow-up questions

- **Is the limit protecting the system or billing?** Billing needs more accuracy and durable counting.
- **Accuracy or availability?** The rate limiter mustn't become a single point of failure; return 429 with `Retry-After` and log blocked tenants to tune quotas.
- **Trap:** "`INCR` then `EXPIRE` as two commands is enough." A crash between them leaves a counter that never expires.
