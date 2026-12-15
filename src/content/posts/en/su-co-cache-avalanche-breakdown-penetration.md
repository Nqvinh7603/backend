---
title: "Cache failures: avalanche, breakdown, penetration, hot keys and big keys"
description: "Six failures that turn the cache from a shield into a weak spot: the cache going down, many keys expiring at once, a hot key expiring, keys that don't exist, keys that are too hot, values that are too big. Causes, fixes (jitter, single-flight, null caching, Bloom filters, local caches) and eviction policies."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [cache-avalanche, cache-stampede, cache-penetration, bloom-filter, hot-key, eviction-policy]
---

> **Caching** series: [1. Cache-aside and invalidation](/en/posts/cache-aside-va-invalidation) · **2. Cache failures: avalanche, breakdown, penetration** · [3. Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review)

[Post 1](/en/posts/cache-aside-va-invalidation) is about the cache being **wrong**; this one is about the cache **failing to absorb the load**, so requests pour into the database and it goes down even though the code has no bug. You'll learn to recognize six failures, fix them and pick an eviction policy. Read post 1 first (cache-aside, TTLs); Redis internals are in the [Redis series](/en/posts/redis-ben-trong-vi-sao-nhanh).

:::summary
```mermaid
flowchart LR
  A["Avalanche: cache down<br/>or many keys expire at once"] --> DB[("DB sized for 1% of load")]
  B["Breakdown: one hot key expires"] --> DB
  P["Penetration: key doesn't exist"] --> DB
```

- A 99% hit rate means the DB is sized for **1% of the load**: losing the cache is an incident, not a slowdown.
- **Avalanche**: the cache dies or many keys expire together. Fix: HA, bulkheads, TTL **jitter**.
- **Breakdown**: **one** hot key expires and thousands of requests reload it. Fix: background refresh, a mutex, **single-flight**.
- **Penetration**: keys that exist in neither cache nor DB. Fix: validation, short-TTL empty values, a **Bloom filter**.
- A **hot key** isn't fixed by adding nodes; a **big key** gets split and deleted with `UNLINK`.

**Read on if:** you are preparing a cache for a flash sale.
:::

::::sheet
### Why cache incidents are dangerous
A 99% hit rate means the DB is sized for 1% of the load: losing the cache is an **incident**, not a slowdown. The three classics differ in how many keys are involved.

| Incident | What happens |
| --- | --- |
| Avalanche | Cache down, or many keys expire together |
| Breakdown | One hot key expires |
| Penetration | Key exists in neither cache nor DB |

### Avalanche and TTL jitter
If the cache dies you need HA and **DB protection** (bulkhead, circuit breaker). A million keys with `TTL = 3600` all vanish at 01:00; **jitter** spreads the expiry times.

```java
ttlWithJitter(600, 0.1)
// -> [644, 623, 553, 645, 651]
// expiry spread over 540–660 seconds
```

### Breakdown: only one request loads
A hot key expires, thousands of requests miss and run the query together (a **stampede**). Measured on Caffeine: 100 threads doing check-then-put hit the DB 100 times, `cache.get(key, loader)` once.

```mermaid
flowchart TD
  A{"Hot key expires"} -->|"Known keys"| B["Background refresh, no TTL"]
  A -->|"Whole cluster"| C["Mutex on Redis"]
  A -->|"Within one JVM"| D["Single-flight in Caffeine"]
  A -->|"No locks"| E["XFetch early reload"]
```

### Penetration and Bloom filters
For an id that doesn't exist, cache-aside never loads anything, so every request reaches the DB. A **Bloom filter** answers "definitely not" or "maybe": 1 million ids at 1% error cost just 1.14 MB.

- Validate malformed ids right at the API
- A Bloom filter blocks random ids
- Cache empty values for 30–60 s to catch the rest

### Hot keys, big keys, memory limits
A key always lives on one node, so a **hot key** overloads that node and adding nodes doesn't help. A multi-MB **big key** blocks Redis, which runs commands on one thread.

| Problem | Fix |
| --- | --- |
| Hot key | Short-TTL local cache, replicate the key |
| Big key | Split, compress, delete with `UNLINK` |
| Hit `maxmemory` | `allkeys-lru` or `allkeys-lfu` |

### Remember
- A cache restarting empty can kill the DB a second time.
- Hashing spreads keys, not load: hot keys still pile up.
- Bloom filters have no false negatives and can't delete items.
- The default `noeviction` rejects writes when full.
### Interview points
- Avalanche, breakdown, penetration? → Many keys, one hot key, keys that don't exist.
- A hot key expiring overloads the DB? → Single-flight always on, plus background refresh or mutex.
- Downside of caching nulls? → Every junk id takes up a key.
### Common mistakes
- Trusting `@Cacheable(sync = true)` to stop stampedes across instances.
- `disableCachingNullValues()` opens the door to penetration.
- `volatile-*` with keys lacking a TTL leads to OOM errors.
::::

::::lab
**Task:** Protect MiniWallet's `GET /accounts/{id}/balance` (Phase 2) from breakdown, avalanche and penetration.

**Write yourself:** single-flight, jitter, caching `NOT_FOUND` in `BalanceQueryService` · **Agent may help with:** the query counter, a concurrent test harness.

1. Count DB queries; add `pg_sleep(0.1)` to the balance query to stand in for a heavy query.
2. Delete key `balance:v1:1`, fire 200 concurrent `GET /accounts/1/balance`, print the query count and the time.
3. Add single-flight: one request per key loads from the DB, the others wait for its result. Rerun step 2.
4. Make the TTL 60 seconds ±10%; write 1000 keys and print the smallest and largest TTL.
5. Call `GET /accounts/999/balance` 100 times, count queries; cache `NOT_FOUND` for 30 seconds and count again.

### What you should see
```text
no single-flight : 200 concurrent GET -> {200=200} | DB queries = 200 | 2235 ms
single-flight    : 200 concurrent GET -> {200=200} | DB queries = 1 | 196 ms
no jitter : 1000 keys, TTL min = 59 s, max = 60 s, distinct expiry seconds = 2, busiest second = 953 keys
jitter    : 1000 keys, TTL min = 54 s, max = 66 s, distinct expiry seconds = 13, busiest second = 98 keys
no null caching : 100 GET /accounts/999/balance -> {404=100} | DB queries = 100
cache NOT_FOUND : 100 GET /accounts/999/balance -> {404=100} | DB queries = 1 | ttl = 29 s
```

### Break it
Create 4 `BalanceQueryService` objects (standing in for 4 instances) sharing Redis and the DB, and split the 200 requests across them: the DB gets 4 queries. In-memory single-flight only merges within one JVM; the whole cluster needs a mutex in Redis.

### Questions the agent asks you
- The request loading from the DB hangs for 30 seconds: what happens to the 199 waiting ones?
- With random ids, does caching `NOT_FOUND` still help, and what does a Bloom filter add?
- Account 999 is opened just after `NOT_FOUND` was cached: what then?
::::

## 1. The problem

A warm-up loads 1 million keys at 00:00, all with `TTL = 3600`. At exactly 01:00 every key disappears, and 10,000 req/s fall onto a DB built for 100 queries/s. The pool drains, requests time out, clients retry, and **the DB goes down**.

## 2. Key idea

The cache is a dike and the DB a field that can only take a puddle.

| Incident | What happens | Main fix |
| --- | --- | --- |
| **Avalanche** (down) | the cache cluster dies under load | Sentinel/Cluster, circuit breaker, bulkhead limiting misses to the DB |
| **Avalanche** (expiry) | many keys expire in the same second | TTL ± 10% jitter |
| **Breakdown** | one hot key expires, a thousand requests reload it (stampede) | background refresh, Redis mutex, single-flight |
| **Penetration** | nonexistent ids, every one hits the DB | validation, empty values cached 30–60 s, Bloom filter |
| **Hot key** | one key always lives on one node | local cache with 1–5 s TTL, key copies `#1..#N` |
| **Big key** | a 5 MB value blocks Redis | split, compress; delete with `UNLINK` |

### 2.1 How do you stop a stampede?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| In-JVM single-flight (`cache.get(key, loader)`) | always on, nearly free | as the only defense with 50 pods: still 50 loads |
| Redis mutex `SET lock:key token NX PX 3000` | hot keys across many pods | every key: one extra round trip per miss |
| Background refresh, no TTL | a small, known hot set (home page, flash sale) | you don't know which keys are hot |

### 2.2 What gets forgotten?

- Redis restarts **empty**: open traffic right away and the DB falls a second time. Warm up, then ramp traffic.
- `@Cacheable(sync = true)` is single-flight only **inside one JVM** with Caffeine; with Redis it doesn't lock per key.
- A cache-only Redis uses `allkeys-lru`/`allkeys-lfu`, not `volatile-*`.

## 3. In Java

```java
static long ttlWithJitter(long baseSeconds, double jitterRatio) {
    long spread = (long) (baseSeconds * jitterRatio);
    return baseSeconds + ThreadLocalRandom.current().nextLong(-spread, spread + 1);
}
// ttlWithJitter(600, 0.1) -> [644, 623, 553, 645, 651]: expiries spread over 540–660 s

Cache<Long, Product> local = Caffeine.newBuilder()
        .expireAfterWrite(Duration.ofSeconds(2))   // hot key: Redis sees a few reads/s per pod
        .build();
Product p = local.get(id, productRepo::load);     // single-flight: 100 threads miss -> 1 load
// naive check-then-put, 100 threads: DB calls = 100
// cache.get(key, loader), 100 threads: DB calls = 1
```

Other languages: Go has `golang.org/x/sync/singleflight`; Node.js keeps a `Map` of in-flight Promises per key.

::::deep[Bloom filters: size and limits]
A Bloom filter answers "**definitely not here**" or "maybe here": no false negatives, false positives at a chosen rate.

For `n` items and error rate `p`: bits `m = −n·ln p / (ln 2)²`, hash functions `k = (m/n)·ln 2`. 1 million ids at `p = 1%`: **1.14 MB**, `k = 7`; the measured error rate was 1.01%.

Limits: you must load every id from the DB, add new ids with `BF.ADD`, and you **can't delete** items, so rebuild it periodically. Redis 8 ships `BF.RESERVE`/`BF.ADD`/`BF.EXISTS`; on the JVM there is Guava's `BloomFilter`.
::::

## 4. Working with AI

**Give the AI:** a two-tier Caffeine + Redis setup, a warm-up job, a test counting DB calls when 100 threads miss together.

**Check in AI-written code:**

- [ ] TTLs have jitter, not one constant for a million keys.
- [ ] No reliance on `@Cacheable(sync = true)` to stop stampedes across pods.
- [ ] Endpoints taking arbitrary ids validate them and cache nulls briefly or use a Bloom filter.
- [ ] No `DEL` on big keys, no `KEYS *` in production.

## 5. Exercises

### Exercise 1: Flash sale at 30,000 req/s

At 20:00, 50 products go on sale; expect 30,000 req/s on their detail pages. The DB handles at most 2,000 queries/s, and there are 40 pods. Design the cache so the DB survives.

::::deep[Solution to Exercise 1]
- **Preloaded allowlist**: at 19:50 a job loads the 50 products into Redis **without TTL** and overwrites them every 5 s: no breakdown.
- **Hot keys**: a Caffeine local cache with a 2 s TTL. 40 pods × 50 keys × 0.5 reads/s = 1,000 Redis reads per second instead of 30,000.
- **Stampede**: `cache.get(key, loader)` so each pod loads each key once.
- **Penetration**: ids outside the allowlist get 404 without touching the DB.
- **Bulkhead**: at most 50 concurrent cache-miss queries to the DB.
- Stock decrements don't rely on the cache: `UPDATE ... WHERE stock > 0` or an atomic `DECR`.
::::

### Exercise 2: "Duplicate loads prevented"

The AI configures `RedisCacheManager` with `disableCachingNullValues()` and `@Cacheable(value = "product", sync = true, unless = "#result == null")`, described as "prevents stampedes and penetration". The service runs 30 pods, and a bot is scanning random ids. What's wrong?

::::deep[Solution to Exercise 2]
- **Stampede**: `sync = true` with Redis doesn't lock per key; even where it does, it's per JVM, so 30 pods load 30 times. Put Caffeine `get(key, loader)` in front, plus a Redis mutex for the few truly hot keys.
- **Won't even run**: `sync = true` doesn't support `unless`; Spring throws `IllegalStateException` on the first call. Drop `unless`.
- **Penetration**: nulls aren't cached, so every bot id hits the DB every time. Validate the id format, cache nulls for 30 s, or use a Bloom filter of all existing ids.
::::

## Summary

- Avalanche is many keys or the whole cluster; breakdown is one hot key; penetration is nonexistent keys.
- TTLs always get jitter; an empty cache after a restart needs a warm-up.
- Single-flight is always on; `sync = true` isn't enough across pods.
- More nodes don't fix a hot key: use a local cache.
- A cache-only Redis uses `allkeys-lru`/`allkeys-lfu`; delete big keys with `UNLINK`.

Read more: [Cache-aside and invalidation](/en/posts/cache-aside-va-invalidation).

## Useful phrases for interviews

- "A 99 percent hit rate means the database is only sized for one percent of the traffic, so losing the cache is an outage, not a slowdown."
- "We add jitter to every TTL so keys loaded together don't expire together."
- "Single-flight collapses concurrent misses into one load per key, but only within a single instance."
- "For the handful of really hot keys, we don't expire them at all; a background job refreshes them."
- "A Bloom filter in front of the cache answers 'definitely not here', which stops random-id attacks for about ten bits per id."
- "Adding nodes doesn't fix a hot key, because one key always lives on one node; we put a short-lived local cache in front of it."
- "We delete big keys with UNLINK, so the memory is freed on a background thread."
- "For a Redis that's purely a cache, I'd use allkeys-lfu; volatile policies can end in OOM errors if keys have no TTL."
