---
title: "What are cache avalanche and cache breakdown (hot key expiry), and how do you handle them?"
level: mid
access: pro
order: 220
subtopic: cache-failures
tags: [cache-avalanche, cache-stampede, resilience]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-penetration-bloom-filter, redis-ttl-expiration-eviction, multi-level-cache-local-redis]
---

## Short answer

**Avalanche**: lots of keys expire at the same time, or the whole cache cluster dies, and all the load falls on the DB. **Breakdown** (also called a stampede): **one very hot key** expires, and thousands of requests miss at once and all go to reload it. Fix them with **TTL jitter**, **letting only one request reload**, and a **circuit breaker** when the cache is down.

## 1. How do the three concepts differ?

| Problem | Cause | Main fix |
|---|---|---|
| Avalanche | Many keys expire together, or Redis goes down | TTL + jitter, multi-level cache, circuit breaker |
| Breakdown | One hot key expires | Single-flight, logical expiry, early refresh |
| Penetration | Queries for keys that **don't exist**, so the cache never hits | Cache empty values, Bloom filter |

Define the three concepts clearly before talking about solutions: interviewers often check this.

## 2. How do you prevent breakdown?

| Approach | Idea | Trade-off |
|---|---|---|
| Mutex / single-flight | Only one request loads from the DB; the rest wait or get the old copy | Waiters get slower |
| Logical expiry | Store a logical expiry; once past it, return the old copy and reload in the background | Accept slightly stale data |
| Refresh-ahead / XFetch | Randomly refresh before expiry | A few extra DB reads |
| No TTL for hot keys | Delete actively when the data changes | Invalidation must be right |

```text
SET lock:product:42 <token> NX PX 3000   # only one instance may reload
# Within one JVM: Caffeine LoadingCache already merges loads for the same key
```

## 3. How do you prevent avalanche?

- **TTL = base + random**, e.g. 600 s ± 10%, so keys don't all expire together after a warm-up or deploy.
- **Multi-level cache**: a local cache in the JVM still absorbs load when Redis is slow.
- **When the whole Redis cluster dies at peak**: see section 4.

## 4. What do you do when Redis goes down at peak time?

1. **Circuit breaker with a short timeout** (tens of ms) so threads don't hang waiting on Redis.
2. **Limit the number of requests that reach the DB** (bulkhead); don't let every request "fall back to the DB".
3. **Return defaults or stale data** for non-critical endpoints.
4. **Prioritize critical flows** such as payments.

The goal is **controlled degradation**: shedding load on purpose is better than letting the DB go down too.

## Summary

- Avalanche: many keys expire together or the cache dies. Breakdown: one hot key expires. Penetration: keys that don't exist.
- Add jitter to TTLs so keys don't expire together.
- Hot key: only one request reloads (single-flight or an `NX PX` lock).
- Cache down: circuit breaker, bulkhead, stale data, prioritize critical flows.

## Follow-up questions

- **How do you warm up the cache after a deploy?** Preload the hottest keys and ramp up traffic gradually.
- **What if the reload lock expires before the reload finishes?** Another request reloads too; set `PX` longer than the reload time and delete the lock only with your own token.
- **Why not let every request fall back to the DB?** The DB can't take the cache's full load and will go down too.
- **Trap:** "Adding Redis replicas prevents avalanche." If the avalanche comes from TTLs expiring together, replicas don't help.
