---
title: "Rate limiting: five algorithms, a token bucket on Redis, and designing a distributed limiter"
description: "Fixed window, sliding log, sliding window counter, leaky bucket and token bucket compared on one example; why token bucket is the usual pick; a token bucket in Redis Lua, fetching tokens in batches, and what to decide when Redis is slow or down."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [rate-limiting, token-bucket, redis, lua, api-gateway]
---

> **Caching in system design** series: [1. Multi-level cache and counters](/en/posts/cache-nhieu-tang-va-bo-dem-quy-mo-lon) · **2. Rate limiting**

Rate limiting caps how many requests a "subject" (user, API key, IP) may send in a period of time, to stop abuse and protect the systems behind it. This post compares five algorithms on the same example, builds a distributed token bucket on Redis, and answers the question "which algorithm should I pick?"

:::summary
- Fixed window is the simplest, but lets through twice the limit at the boundary between two windows.
- Sliding window counter estimates with a weighted average of two windows: more accurate, still only 2 counters.
- Leaky bucket queues requests and drains them at a steady rate: smooth output, but requests have to wait.
- Token bucket only stores "how many tokens are left, and when was it last updated": little memory, low latency, controlled bursts. It's usually the default.
- Distributed: one Lua script on Redis to read-compute-write atomically; fetch tokens in batches to save a round-trip per request.
- Trap #1: not deciding up front what to do when Redis dies (fail-open or fail-closed).

**Picture it:** a token bucket is like entry tickets at a gate. A machine prints tickets at a steady pace into a box that holds at most N; a visitor with a ticket walks right in, and when the tickets run out, people wait outside.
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

## 1. Where to put the rate limiter, and what to limit by

**Key idea:** the closer to the edge, the cheaper (API gateway, Nginx), but business limits (pricing plan, API type) need to live in the gateway or inside the service.

- **By subject**: API key, user id, IP (for requests that aren't logged in), or a combination (user + endpoint).
- **By layer**: Nginx `limit_req` does coarse blocking by IP; the gateway (Spring Cloud Gateway, Kong) limits by API key and plan; the service limits expensive actions (sending an OTP: 3 times per 10 minutes).
- **Response**: `429 Too Many Requests` with `Retry-After`, plus headers showing the remaining quota (`RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`) so clients can throttle themselves.

The running example in this post: **a limit of 10 requests/minute per API key**.

## 2. Five algorithms

**Key idea:** the algorithms differ in three ways: how they handle bursts at the boundary, how much memory they need per key, and whether requests have to wait.

### 2.1. Fixed window counter

One counter per minute, `rl:{key}:{minute}`; `INCR` it, and if it's > 10, reject; the key expires after 60 s. Cheap and easy, but a client that sends 10 requests at 00:59 and 10 at 01:00 gets **20 requests through in 2 seconds**.

### 2.2. Sliding window log

Store the timestamp of every request in a ZSET; on each request, remove entries older than 60 s and count. Perfectly accurate, but memory grows with the number of requests (10 timestamps per key; with a limit of 10,000/minute that's 10,000 elements per key).

### 2.3. Sliding window counter

Keep the counters for the previous minute and the current one, and estimate:

```
estimate = count_this_minute + count_previous_minute × (share of the previous minute still inside the window)
```

At second 18 of the current minute (30% of the way in), with 8 requests in the previous minute and 3 in this one: estimate = 3 + 8 × 0.7 = 8.6 < 10 → allow. More accurate than fixed window, still just two numbers. The error comes from assuming the previous minute's requests were spread evenly; Cloudflare reports a very small error on real traffic.

### 2.4. Leaky bucket

Requests go into a fixed-size queue; a worker takes them out at a fixed rate (10/minute). When the queue is full, reject. The output is very even, which fits when the backend can only handle a fixed rate (for example a third-party API). The downside: requests **wait** in the queue, so latency goes up; a message queue is a natural way to build it.

### 2.5. Token bucket

A "bucket" holds at most `capacity` tokens and is refilled at `rate` tokens per second. Each request takes one token; with no tokens left, reject. You only store **two numbers**: tokens left and the time of the last refill; when a request comes in, you top up tokens for the time that has passed.

| | Fixed window | Sliding log | Sliding counter | Leaky bucket | Token bucket |
| --- | --- | --- | --- | --- | --- |
| Memory / key | 1 number | N timestamps | 2 numbers | a queue | 2 numbers |
| Burst at the boundary | ×2 gets through | no | small | no | yes, up to `capacity` |
| Requests must wait | no | no | no | **yes** | no |
| Even output | no | no | no | **very even** | fairly even |

:::tradeoff[Why token bucket is the usual pick]{level=mid}
- Small memory (2 numbers per key) and O(1) per request, so it scales to tens of millions of keys.
- Requests don't wait as with a leaky bucket, so latency stays low.
- It allows bounded bursts (`capacity`), which matches real user behavior (open the app, fire 5 requests at once).
- Two easy parameters: `rate` is the average speed, `capacity` is the maximum burst.
- When the backend needs perfectly even output, pick a leaky bucket instead.
:::

:::pitfall[Thinking a sliding window stops bursts]{level=mid}
Every window-based algorithm only limits the **total** inside the window: 10 requests/minute can still all arrive in the first 100 ms. If the backend can't take short bursts, add a second limit at a smaller scale (say 3 requests/second) or use a leaky bucket.
:::

## 3. A distributed token bucket on Redis

**Key idea:** many gateway instances must share one bucket, so the state lives in Redis. Reading, computing and writing must happen inside one Lua script so there's no race.

If the client `GET`s the token count, computes in Java and then `SET`s it, two instances can both read "1 token left" and both allow the request. Lua runs atomically on Redis (Redis executes commands one at a time), so it solves this. `WATCH/MULTI` (Redis's optimistic locking) also works, but you have to retry on conflict; Lua is simpler and faster.

```lua
-- KEYS[1] = rl:{apiKey}   ARGV: rate (tokens/s), capacity, now_ms, requested
local rate, cap, now, req = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])
local s = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(s[1]) or cap
local ts = tonumber(s[2]) or now
tokens = math.min(cap, tokens + (now - ts) / 1000 * rate)   -- top up
local allowed = tokens >= req
if allowed then tokens = tokens - req end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000) + 1000)
return { allowed and 1 or 0, tostring(tokens) }
```

Note: take `now` from Redis (`redis.call('TIME')`) rather than from the caller, so clock skew between instances doesn't break the math.

Memory estimate: each key is a small hash of ~100 bytes. 10 million active API keys ≈ 1 GB, which fits one Redis. Load: 200K requests/s through the gateway means 200K script calls/s, more than one node can do (~50–80K commands/s), so use Redis Cluster; keys are per API key, so they spread evenly across slots.

::::deep[Fetching tokens in batches and local limits]
One round-trip to Redis per request adds ~0.5–2 ms, and Redis load equals gateway load. Ways to cut it:

- **Batch fetching**: an instance calls the script with `requested = 20`, keeps 20 tokens in memory and serves 20 requests without calling Redis. When they run out, it fetches a new batch. The cost: an instance may hold tokens it never uses (the global limit drifts a little), so keep batches small relative to `capacity` and give them a short expiry.
- **Evenly split local limits**: N instances, each limiting `limit / N` in memory with Guava or Bucket4j. No Redis needed, but it's wrong when the load balancer distributes unevenly or the number of instances changes.
- **Two layers**: local for coarse blocking (cheap DDoS protection), Redis for precise per-plan quotas.

Java libraries: **Bucket4j** (token bucket, with Redis/Hazelcast/JCache backends), **Resilience4j RateLimiter** (per-period limits, inside one JVM), **Guava RateLimiter** (smooth token bucket inside one JVM; `acquire()` blocks and waits, so it behaves like a leaky bucket if misused). Spring Cloud Gateway ships a `RequestRateLimiter` that uses a Redis + Lua token bucket.
::::

:::pitfall[What the rate limiter does when Redis dies]{level=senior}
Decide in advance, based on what the limit is for:

- **Fail-open** (let everything through): fits when the limit is about fairness or light abuse protection; the system doesn't go down because of Redis.
- **Fail-closed** (block everything): fits when the limit protects something expensive or dangerous (sending SMS OTPs, moving money).
- Usually combined: a short Redis timeout (5–10 ms), a circuit breaker, and a fallback to an in-memory local limit when Redis errors. See [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
:::

## 4. Designing it in an interview

**Key idea:** present it in this order: requirements (what to limit by, how accurate), algorithm, where state lives, the request path, and failures.

```mermaid
flowchart LR
  C[Client] --> G[API Gateway]
  G -->|Lua script| R[(Redis Cluster)]
  G -->|allow| S[Service]
  G -->|429 + Retry-After| C
  P[(Plans table)] -.->|cached config| G
```

Things worth saying without being asked:

- Per-plan quota config lives in the DB, cached in the gateway, and changes without a deploy.
- Multi-region: one Redis per region, split the quota per region or accept some drift; global sync on every request is too slow.
- Logs and metrics: blocked requests per key and endpoint, to spot buggy clients or attacks.
- Clients should retry with exponential backoff + jitter on a 429, and respect `Retry-After`.

## Exercises

### Exercise 1: Rate limiting a public API with several plans

**Task:** an API has 3 plans: Free 60 requests/minute, Pro 1,000/minute, Enterprise 10,000/minute with a burst of 2,000. There are 5 million API keys and a peak of 150K requests/s through 30 gateway instances. Pick the algorithm, parameters, storage, and what to do when Redis is slow.

::::deep[Solution to Exercise 1]
- **Algorithm**: token bucket for every plan. Free: `rate = 1/s`, `capacity = 60`. Pro: `rate ≈ 16.7/s`, `capacity = 1,000`. Enterprise: `rate ≈ 167/s`, `capacity = 2,000` (the burst in the contract).
- **Storage**: Redis Cluster, key `rl:{apiKey}`. Memory: 5M × ~100 B ≈ 500 MB. Load of 150K commands/s → 3–4 masters (each ~50K scripts/s), one replica per master.
- **Cutting load**: Enterprise calls a lot → fetch tokens in batches of 50 per instance; Free/Pro call the script on every request (few requests per key).
- **When Redis is slow**: 10 ms timeout, circuit breaker opens at > 50% errors in 10 s; while open, use local Bucket4j with a `limit / 30` quota. Fail-open for reads, fail-closed for endpoints that cost money (sending SMS).
- **Response**: `429`, a `Retry-After` computed from the time needed to get 1 token, plus the quota headers.
::::

## Remember

- Explain why fixed window lets through double at the boundary, and how the sliding window counter estimates.
- Compare leaky bucket and token bucket: which one makes requests wait, which one allows bursts.
- Write the core of the token bucket Lua script and explain why it has to run inside Redis.
- Know two ways to cut round-trips to Redis and what they cost.
- Decide fail-open or fail-closed for each kind of endpoint.

## Interview questions

### Mid

:::interview[What's wrong with a fixed window?]{level=mid}
**Bursts at the boundary: a client piles requests at the end of one window and the start of the next, and gets nearly double the limit through in a very short time.**

A sliding window counter or a token bucket reduces the problem while still needing only a few numbers per key.
:::

:::interview[How do token bucket and leaky bucket differ?]{level=mid}
**A token bucket limits the average rate but allows bursts up to capacity and never makes requests wait; a leaky bucket queues requests and drains them at a fixed rate, giving even output but higher latency.**

Token bucket suits user-facing APIs. Leaky bucket suits a backend that can only take a fixed rate, for example calling a partner limited to 100 requests/s.
:::

:::interview[Why is building a rate limiter with GET then SET on Redis wrong?]{level=mid}
**Two instances read the same old value, both decide to allow, and both write, so more requests get through than the limit (a read-modify-write race condition).**

Use one atomic command (`INCR` for a fixed window) or a Lua script for multi-step algorithms; `WATCH/MULTI` also works but needs retries.
:::

### Senior

:::interview[Design a distributed rate limiter for an API gateway at 200K requests/s.]{level=senior}
**A token bucket per API key, state in Redis Cluster, read-compute-write in one Lua script; add token batches and local limits to depend less on Redis.**

Estimate: 200K scripts/s needs 3–4 masters. Quota config is cached in the gateway. When Redis fails: short timeout, circuit breaker, fall back to local limits; choose fail-open/closed per endpoint. Return 429 with `Retry-After`, and measure blocked requests.
:::

:::interview[How do you rate limit across several regions?]{level=senior}
**Don't sync across regions on every request (too slow); split the quota per region, or let each region limit on its own and sync counters asynchronously, accepting a small drift.**

If the quota is a billing contract, reconcile precisely from usage logs afterwards, not with the real-time limiter.
:::

:::interview[A slow Redis rate limiter is pushing up p99 for the whole API. What do you do?]{level=senior}
**Make fewer calls and cap the wait: fetch tokens in batches, a timeout of a few ms, a circuit breaker, and a local limit when Redis doesn't answer in time.**

Also check: hot keys (one API key carrying most of the load lands on one slot), heavy scripts, the network between gateway and Redis. For a hot key, give it a local limit or split its bucket.
:::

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

---

Notes based on the System Design course (Ronin Engineer), rewritten in my own words.
