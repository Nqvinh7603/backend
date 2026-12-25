---
title: "How would you design a Redis-backed distributed rate limiter for an API gateway at hundreds of thousands of requests per second?"
level: senior
access: max
order: 460
subtopic: redis-patterns
tier: extended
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
  wrong:
    - "A pipeline only saves round-trips; it is not atomic. And the `SET` needs the `GET` result, so they cannot go in one batch."
    - "Replicas lag the master, so the token count read is even staler. Read and write are still two separate steps."
    - "The timeout is only how long a client waits. It does not stop the other gateway's command slipping between `GET` and `SET`."
---

## Short answer

Keep the limit state in **Redis**, update it with **one atomic Lua script**, use a **very short timeout**, and decide upfront whether to **block or allow** when Redis fails.

```mermaid
flowchart TD
  G["Gateway gets a request"] --> L["Atomic Lua on Redis"]
  L -->|"tokens left"| OK["Allow"]
  L -->|"no tokens"| NO["Reject"]
  G -->|"Redis over 5–10 ms"| F{"Sensitive endpoint?"}
  F -->|"yes: block"| NO
  F -->|"no: allow"| LC["Local limiter"]
```

**3 points to say:**

1. Never `GET` then `SET`; use one Lua script.
2. A 5–10 ms timeout.
3. Login and OTP block when Redis fails.

## 1. Why must it be Lua?

Like two cashiers who both see "1 ticket left" and both sell it: `GET` then `SET` lets two gateways both allow the request. Lua runs as one unit on Redis, so nothing slips in between.

```lua
local t = tonumber(redis.call('HGET', KEYS[1], 't')) or tonumber(ARGV[1])
local ok = t >= 1
if ok then t = t - 1 end
redis.call('HSET', KEYS[1], 't', t)
return ok and 1 or 0
```

The full version also refills tokens by elapsed time (token bucket).

## 2. What about 200 thousand requests per second?

- Redis Cluster, keys split by `rl:{apiKey}`.
- Keep connections open and batch commands (pipeline).
- Very large customers: each gateway grabs a batch of 100 tokens instead of asking per request.

## 3. What about several regions?

A cross-region Redis call adds 50–150 ms, which is unacceptable. Each region keeps its own quota by traffic share and accepts a slight overshoot for a few seconds.

## Follow-up questions

- **Is the limit for protection or for billing?** Billing needs more accuracy and durable counting.
- **What do you return when blocked?** 429 with `Retry-After`, and log blocked customers to tune quotas.
- **Trap:** "`INCR` then `EXPIRE` as two commands is enough." A crash in between leaves a counter that never expires.
