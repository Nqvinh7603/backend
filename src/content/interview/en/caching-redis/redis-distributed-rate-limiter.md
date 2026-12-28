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

Keep the token count in Redis, decrement it with one atomic Lua script, and use a very short timeout. Decide upfront whether to block or allow when Redis fails.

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

## 1. `GET` then `SET` lets extra requests through with two gateways

A customer has exactly 1 token left. Gateway 1 runs `GET` and sees 1, and gateway 2 also sees 1 before the other has written. Both let their request through and both `SET` the count to 0, so one request too many got in. Lua runs as one unit on Redis, so no command can slip between the read and the decrement:

```lua
local t = tonumber(redis.call('HGET', KEYS[1], 't')) or tonumber(ARGV[1])
local ok = t >= 1
if ok then t = t - 1 end
redis.call('HSET', KEYS[1], 't', t)
return ok and 1 or 0
```

This script only decrements. The full version also refills tokens by elapsed time (token bucket) and sets a TTL, so keys of customers who stop calling go away.

## 2. Spreading 200 thousand requests per second

Use Redis Cluster with the key `rl:{apiKey}` so customers are spread over many nodes. Gateways keep connections open and batch commands with a pipeline.

One very large customer still lands on a single node. For that customer each gateway takes a batch of 100 tokens and counts down in memory, so 100 requests cost one Redis call. The price is that a gateway that dies loses its unused tokens.

## 3. Each region keeps its own quota

A cross-region Redis call adds 50–150 ms to every request, too slow for a mere check. Split the quota between regions by traffic share and accept a slight overshoot for a few seconds at times.

## Follow-up questions

- **Is the limit for protection or for billing?** Billing needs more accuracy and durable counting.
- **What do you return when blocked?** 429 with `Retry-After`, and log blocked customers to tune quotas.
- **Trap:** Sending `INCR` and `EXPIRE` as two separate commands. If the process dies in between, the counter never expires and the customer stays blocked.
