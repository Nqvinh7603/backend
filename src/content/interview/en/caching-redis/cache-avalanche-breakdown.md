---
title: "What are cache avalanche and cache breakdown (hot key expiry), and how do you handle them?"
level: mid
access: pro
order: 320
subtopic: cache-failures
tags: [cache-avalanche, cache-stampede, resilience]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-penetration-bloom-filter, redis-ttl-expiration-eviction, multi-level-cache-local-redis]
quiz:
  question: "One extremely hot homepage key expires, and thousands of requests miss at once and all query the DB. What is the most on-target fix?"
  options:
    - "Let only one request reload (single-flight or a lock); the rest wait or serve the stale copy"
    - "Add jitter to TTLs so keys expire at different times"
    - "Cache a null value with a short TTL to stop repeated misses"
    - "Put a Bloom filter in front of the cache to block DB requests"
  answer: 0
  why: "This is breakdown (stampede) of one hot key: collapse the reloads into one. Jitter fixes avalanche (many keys expiring together); null caching and Bloom filters fix penetration."
  wrong:
    - "Jitter fixes avalanche, where many keys expire together. Here it is one key, so spreading TTLs does not cut the misses."
    - "Null caching is for keys missing from the DB (penetration). The homepage key has real data; thousands just reload it at once."
    - "A Bloom filter only blocks keys that do not exist. The homepage key is real, so the filter lets every request through."
---

## Short answer

Avalanche: many keys expire at once and the load hits the DB. Breakdown: one very hot key expires and thousands of requests reload it together.

```mermaid
flowchart TD
  M["Misses flood the DB"] --> Q{"Cause?"}
  Q -->|"many keys expire together"| A["TTL with jitter"]
  Q -->|"one hot key expires"| B["Only one request reloads"]
  Q -->|"whole cache cluster down"| C["Circuit breaker"]
```

**3 points to say:**

1. Add a random amount to the TTL.
2. Hot key: only one request reloads it.
3. Cache down: cap the load sent to the DB.

## 1. Cache avalanche: add jitter to the TTL

At 2:00 a job loads 10,000 products into Redis, each with a one-hour TTL. At 3:00 they all expire together and every product read falls through to the DB. That is an avalanche.

The fix is to add a random amount (jitter) to the TTL, say 0–600 seconds. The keys then expire over ten minutes, about 17 per second on average.

## 2. Cache breakdown: let one request reload

A homepage key with 2,000 reads a second expires, and reloading it takes 300 ms. In that time about 600 requests miss and run the same query. That is a breakdown, also called a stampede. Jitter can't help, because there is only one key.

Let exactly one request reload it while the rest wait or get the old copy:

```text
SET lock:product:42 <token> NX PX 3000   # only one instance reloads
```

Inside one JVM, Caffeine `LoadingCache` already merges loads of the same key. To have an old copy to serve, refresh the key before it expires.

Don't mix this up with [penetration](https://steelreed.com/en/interview/caching-redis/cache-penetration-bloom-filter/), where people ask for keys that aren't in the DB either. Caching empty values and Bloom filters are for that problem.

## 3. Redis down: use timeouts and a circuit breaker

If Redis fails at peak time and every request switches to the DB, the DB goes down too. Use short timeouts and a circuit breaker so threads don't hang, then cap how many requests may reach the DB. Keep that capacity for key flows such as payments. Minor features get old data or a default value.

## Follow-up questions

- **What about an empty cache after a deploy?** Preload the hottest keys, then ramp traffic up gradually.
- **The lock expires before the reload finishes?** Another request reloads too. Set `PX` longer than the load time.
- **Trap:** Adding Redis replicas against avalanches. When a key expires, the replicas lose it as well, and the DB still takes the full load.
