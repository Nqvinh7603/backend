---
title: "Rate limiting: five algorithms, a token bucket on Redis, and designing a distributed limiter"
description: "The limit says 10 requests a minute, yet 20 get through in 2 seconds. Fix it step by step, from a per-minute counter to a token bucket, then move it to Redis so many gateways can share it, and plan for the day Redis goes down."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [rate-limiting, token-bucket, redis, lua, api-gateway]
---

> **Caching in system design** series: [1. Multi-level cache and counters](/en/posts/cache-nhieu-tang-va-bo-dem-quy-mo-lon) · **2. Rate limiting**

:::summary
Token bucket is what I reach for first: it costs two numbers per customer and lets them send a small burst within what you allow. With several gateways, the read, the calculation and the write have to be in one Lua script on Redis. Decide early whether requests pass or get blocked when Redis is down.
:::

::::sheet
### What rate limiting is
Capping how many requests one **subject** (API key, user, IP) may send per time window, to stop abuse and protect the backend. Over the cap you return **`429`** with `Retry-After`.

- Nginx `limit_req`: coarse per-IP blocking
- Gateway: per API key and pricing plan
- In the service: costly actions, like OTP 3 per 10 minutes
- `RateLimit-Remaining` headers let clients throttle themselves

### The five algorithms
They differ in three ways: bursts at window edges, memory per key, and whether requests wait. Example: 10 requests per minute.

| Algorithm | Memory/key | Weakness |
| --- | --- | --- |
| Fixed window | 1 number | Lets 2× through at the edge |
| Sliding log | N timestamps | Memory-hungry |
| Sliding counter | 2 numbers | An estimate, small error |
| Leaky bucket | a queue | Requests must wait |

### Token bucket
A bucket holds up to **`capacity`** tokens, refilled at **`rate`** tokens per second; each request takes one. It stores two numbers: tokens left and the last refill time.

```mermaid
flowchart TD
  A["Request arrives"] --> B["Refill tokens for elapsed time"]
  B --> C{"Token left?"}
  C -->|yes| D["Take 1 token, allow"]
  C -->|no| E["429 + Retry-After"]
```

### Distributed on Redis
Many gateways share one bucket, so the state lives in Redis. Read, compute and write sit in **one Lua script** that runs atomically.

```lua
local s = redis.call('HMGET', KEYS[1],
                     'tokens', 'ts')
local tokens = tonumber(s[1]) or cap
local ts = tonumber(s[2]) or now
tokens = math.min(cap,
  tokens + (now - ts) / 1000 * rate)
local allowed = tokens >= req
if allowed then tokens = tokens - req end
redis.call('HSET', KEYS[1],
  'tokens', tokens, 'ts', now)
```

### When Redis is slow or down
Decide up front, based on what the limit protects. Take tokens **in batches** to save a round-trip per request.

| Mode | When |
| --- | --- |
| Fail-open, allow all | Fairness, light abuse protection |
| Fail-closed, block all | Sending OTPs, moving money |
| Combined | 5–10 ms timeout, circuit breaker, local limit |

### Remember
- Token bucket: 2 numbers per key, O(1), bursts up to `capacity`.
- Need perfectly even output? Pick leaky bucket.
- Take `now` from Redis `TIME`, not the caller's clock.
- 200K requests/s exceeds one Redis node: use Redis Cluster.
### Interview points
- What's wrong with fixed window? → Lets twice the limit through at the edge.
- Token vs leaky bucket? → Token allows bursts; leaky queues and drains evenly.
- Why is GET then SET wrong? → Two instances both read "1 left", both pass.
### Common mistakes
- Thinking sliding windows stop bursts: 10 requests can still land in 100 ms.
- Not deciding fail-open or fail-closed before Redis goes down.
- Read-compute-write in Java instead of one atomic Lua script.
::::

::::lab
**Task:** Limit every MiniWallet account to 5 transfers per minute with Redis (Phase 2); over the limit, `429` with `Retry-After`.

**Write yourself:** the Lua script, `TransferRateLimiter`, the `429` error · **Agent may help with:** loading the script through `RedisScript`, a concurrent test harness.

1. Write a Lua sliding window on ZSET `rl:transfer:{accountId}`: time from `TIME`, drop entries older than 60 seconds, under 5 `ZADD` and `PEXPIRE`.
2. `TransferController` calls `TransferRateLimiter.tryAcquire(accountId)` before transferring; when blocked, `429 RATE_LIMITED` with `Retry-After`.
3. Send 7 transfers from A, one from B: print the statuses, ZSET size, TTL.
4. Fire 50 concurrent requests from A: only 5 `201`s.
5. Write a fixed-window version (`INCR` a per-minute key, then `EXPIRE`); send 5 transfers at second 59, 5 at second 00; compare with Lua.

### What you should see
```text
7 transfers from A -> [201, 201, 201, 201, 201, 429(Retry-After 60), 429(Retry-After 60)]
transfer from B    -> 201 | rl:transfer:1 size = 5, ttl = 59 s | transfers in DB = 6
Lua sliding window : 50 concurrent from A -> {201=5, 429=45} | transfers = 5
10 transfers in 1265 ms across the minute boundary:
  fixed window (INCR + EXPIRE) -> {201=10}
  Lua sliding window           -> {201=5, 429=5}
```

### Break it
Drop the Lua and do the same algorithm as separate commands from Java: `ZCARD`, then `ZADD`. Fire the 50 requests again: my two runs let 12 and 36 through instead of 5, because many requests see "room left" before any write.

### Questions the agent asks you
- Why take the time from Redis `TIME`, not from each instance?
- Redis is down: should transfers fail open or fail closed?
- A crash between `INCR` and `EXPIRE`: what happens to the key?
::::

Your API gives each customer 10 requests a minute. The first idea everyone has is a counter in Redis that starts again from 0 each minute. One customer sends 10 requests at 00:59 and another 10 at 01:00. All 20 get through, in two seconds.

The counter isn't wrong. It counts by the minutes on the clock, and customers don't send by the minutes on the clock. This is called a fixed window. It suits places where letting double through for a moment does no harm, and since Redis 8.8 a single `INCREX` command counts, enforces the cap and sets the expiry.

## Looking back over the last 60 seconds

To be stricter, record the time of every request, and for each new one count how many fell in the last 60 seconds. That is a sliding log. It is exact, but a customer allowed 600 requests a minute means remembering 600 timestamps, times the number of customers.

A sliding window counter keeps only two counters, this minute and the previous one, and estimates. At second 18, this minute has 3 requests and the previous one had 8. The 60-second window still covers 70% of the previous minute, so the count is 3 + 8 × 0.7 = 8.6, under 10, and the request passes. The number is slightly off, and in exchange it costs very little.

Both still limit only the total. Ten requests can arrive in the first 100 milliseconds, and if the machine behind can't take that burst, you haven't protected anything yet.

## A bucket of tokens

A token bucket looks at it differently. Each customer has a bucket and tokens drop in at a steady pace, say one a second, until it is full. Each request takes a token, and when the bucket is empty the request is refused. The size of the bucket is how many requests can come at once, and the refill rate is the long-term average. You can tune the two separately.

Nobody actually drops tokens in. You store how many are left and when you last worked it out, and when a request arrives you add what is owed for the time that has passed.

A leaky bucket puts requests in a queue and lets them out at an even pace, so any request may have to wait. I use it when calling a partner's API with a hard quota. For limiting customers calling in, I pick the token bucket.

## Two gateways both see one token left

With several gateways, the bucket has to live somewhere shared, which is Redis. If Java code reads the number of tokens, subtracts and writes it back, two gateways can both read 1 and both let a request through. Put all three steps in one Lua script, and Redis finishes the script before it runs anything else:

```lua
-- KEYS[1] = rl:{apiKey}   ARGV: rate (tokens/s), capacity, requested
local rate, cap, req = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local t = redis.call('TIME')                                  -- Redis's clock, not the caller's
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local s = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(s[1]) or cap
local ts = tonumber(s[2]) or now
tokens = math.min(cap, tokens + (now - ts) / 1000 * rate)     -- refill
local allowed = tokens >= req
if allowed then tokens = tokens - req end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000) + 1000)
return { allowed and 1 or 0, tostring(tokens) }
-- Java: redis.execute(script, List.of("rl:" + apiKey), "1", "60", "1")
```

The time comes from Redis's `TIME` command. If you used each gateway's clock, a machine running a few seconds fast would hand out tokens a few seconds early. The `PEXPIRE` near the end clears out buckets nobody uses any more. The Java call on the last line gives 1 token a second with a bucket of 60.

When you refuse a request, return `429` with `Retry-After` so the customer knows when to try again. If you want a library, Bucket4j works with Redis. Guava and Resilience4j only count within one JVM, so with 30 gateways customers get 30 times the limit.

## When Redis is slow or down

Every request now asks Redis a question, so a slow Redis slows down the whole API. Give that question a timeout of 5 to 10 ms, and decide beforehand what happens when it runs out.

If the limit is there to share things fairly, let requests through, since blocking every customer because a counter broke is worse. If it protects money or something dangerous, like sending OTP texts or moving funds, block. In between, you can fall back to a bucket in each gateway's memory, sized as the limit divided by the number of machines.

Under very high load, let each gateway take 20 tokens at a time and spend them locally, which removes most of the calls to Redis. The total will be slightly off, so keep the batch small compared with the bucket.

## Exercises

### Exercise 1: Three plans

Free gets 60 requests a minute, Pro 1,000, and Enterprise 10,000 with bursts of up to 2,000. There are 5 million API keys and a peak of 150,000 requests a second through 30 gateways. Choose the algorithm, the parameters, where to store it, and what to do when Redis is slow.

::::deep[Solution to Exercise 1]
A token bucket for all three plans. Free refills 1 token a second with a bucket of 60. Pro refills about 16.7 a second with a bucket of 1,000. Enterprise refills about 167 a second with a bucket of 2,000.

Store them in a Redis Cluster under `rl:{apiKey}`. 5 million keys at around 100 bytes each is about 500 MB. 150,000 calls a second needs 3 to 4 masters, each with a replica. Enterprise takes 50 tokens at a time to reduce the load.

The timeout is 10 ms. If more than half the calls fail within 10 seconds, stop calling Redis and switch to Bucket4j in memory with the limit divided by 30. Read endpoints let requests through; the endpoint that sends SMS blocks them.
::::

### Exercise 2: A limiter that "stops bursts"

AI writes a sliding window log with a ZSET, limited to 600 requests a minute, and says it "stops bursts, safe for a search API that can only take 20 requests a second". Is that right? How much memory does it need for 1 million keys?

::::deep[Solution to Exercise 2]
It isn't. It only limits the total to 600 in 60 seconds, and those 600 can arrive within one second, 30 times what the search API can take. Add a token bucket that refills 20 tokens a second with a small bucket, or use a leaky bucket.

Memory: each key remembers up to 600 timestamps, so 1 million keys means 600 million entries, tens of GB. A token bucket for the same number of keys takes about 100 MB.
::::

## Useful phrases for interviews

- "Rate limiting protects downstream services from abusive clients."
- "A token bucket allows short bursts up to its capacity."
- "A leaky bucket smooths output to a constant rate."
- "Fixed windows let through a burst at the boundary."
- "We throttle free-tier keys to sixty requests a minute."
- "The Lua script makes the check-and-decrement atomic."
- "For read endpoints we fail open if Redis is down."
- "OTP sending fails closed because each SMS costs money."
- "Each plan has its own quota stored in the database."
- "Clients should retry with exponential backoff after a 429."
