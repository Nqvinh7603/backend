---
title: "What are cache avalanche and cache breakdown (hot key expiry), and how do you handle them?"
level: mid
access: pro
order: 70
tags: [cache-avalanche, cache-stampede, resilience]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-penetration-bloom-filter, redis-ttl-expiration-eviction, multi-level-cache-local-redis]
---

## Short answer

Avalanche: a huge number of keys expire at once, or the whole cache cluster dies, and all load falls on the DB. Breakdown (stampede): one extremely hot key expires and thousands of requests miss together and all reload it from the DB. Penetration is the third case: queries for keys that do not exist, so the cache never hits. Remedies: jittered TTLs, single-flight/locking on reload, early refresh, and a circuit breaker when the cache goes down.

## Deep dive

### Breakdown: which fix

| Approach | Idea | Trade-off |
|---|---|---|
| Mutex / single-flight | Only one request hits the DB; others wait or get the old value | Extra latency for waiters |
| Logical expiry | Store a logical deadline; once past it, serve the old value and reload in background | Slightly stale data |
| Refresh-ahead / XFetch | Probabilistically refresh before expiry | A few extra DB reads |
| No TTL on hot keys | Invalidate explicitly on change | Invalidation must be solid |

Inside one JVM, Caffeine `LoadingCache` already coalesces loads per key (single-flight). Across instances, use `SET lock:key token NX PX 3000` so only one instance reloads.

### Avalanche

- TTL = base + random (e.g. 600s ± 10%) so keys do not all expire together after a warm-up or deploy.
- Multi-level caching: a local cache still absorbs load when Redis is slow.
- When the whole Redis cluster dies at peak: a circuit breaker with a short timeout (tens of ms) so threads do not hang, a cap on concurrent DB requests (bulkhead), default/stale data for non-critical endpoints, and priority for the checkout path. Do not let every request "fall back to the DB", or the DB dies next.

## Tips & follow-ups

- Define the three terms clearly before proposing fixes; interviewers often check exactly that.
- Follow-up: how do you warm the cache after a deploy? Preload the top hot keys and ramp traffic gradually.
- Senior point: deliberate load shedding beats a dead DB; the goal is controlled degradation.
- **Common misconception:** adding Redis replicas prevents avalanche. If it is caused by synchronized TTLs, replicas do nothing.
