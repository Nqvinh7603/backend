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
---

## Short answer

**Avalanche**: a great many keys expire at the same moment, or the whole cache cluster goes down, and all the load hits the DB. **Breakdown** (stampede): **one extremely hot key** expires and thousands of requests miss together and all go to reload it.

```mermaid
flowchart TD
  M["Misses flood the DB"] --> Q{"What caused it?"}
  Q -->|"many keys expire together"| A["TTL with jitter"]
  Q -->|"one hot key expires"| B["Only one request reloads"]
  Q -->|"whole cache cluster down"| C["Circuit breaker, serve stale"]
```

**3 points to say:**

1. **TTL = base + random** (e.g. 600 s ± 10%) so keys don't **all expire together** after a deploy or warm-up.
2. Hot key: **only one request reloads** (single-flight or a `SET NX PX` lock); the rest wait or get the stale copy.
3. Cache down: **circuit breaker**, bulkhead, serve stale data, prioritize critical flows; different from **penetration** (asking for keys that don't exist).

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

## Follow-up questions

- **How do you warm up the cache after a deploy?** Preload the hottest keys and ramp up traffic gradually.
- **What if the reload lock expires before the reload finishes?** Another request reloads too; set `PX` longer than the reload time and delete the lock only with your own token.
- **Why not let every request fall back to the DB?** The DB can't take the cache's full load and will go down too.
- **Trap:** "Adding Redis replicas prevents avalanche." If the avalanche comes from TTLs expiring together, replicas don't help.
