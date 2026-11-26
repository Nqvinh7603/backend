---
title: "When should you use an in-JVM local cache instead of (or alongside) Redis?"
level: senior
access: pro
order: 150
tags: [local-cache, caffeine, multi-level-cache]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-db-consistency-race, redis-latency-hot-key-big-key, cache-avalanche-breakdown]
---

## Short answer

A local cache (Caffeine) is the fastest, around a hundred nanoseconds with no network hop, but every pod holds its own copy, which makes invalidation hard and costs heap. Use it for small, extremely read-heavy data that can be a few seconds stale: config, catalogues, ultra-hot keys. Redis is the shared cache for larger data or data that must be more consistent across instances. The two often go together: L1 local, L2 Redis, L3 DB.

## Deep dive

| | Local (Caffeine) | Redis |
|---|---|---|
| Latency | ~100 ns | 0.2–1 ms (network) |
| Capacity | Bounded by heap, affects GC | Tens of GB, separate from the app |
| Cross-pod consistency | One copy per pod | One shared copy |
| When Redis dies | Still serves | Cache gone |

Invalidating L1: a short TTL (5–30 seconds) is simplest; for faster invalidation publish events over Redis Pub/Sub or Kafka so every pod drops the key. Pub/Sub can lose messages, so keep the TTL anyway. Redis 6 has client-side caching (tracking): the server pushes invalidations to clients that read a key.

```java
Cache<String, Product> l1 = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(10))
    .recordStats()
    .build();
Product p = l1.get(key, k -> redisOrDb(k));  // coalesces loads per key
```

Cache vs buffer: a cache holds a copy for fast re-reads, and dropping it is still correct; a buffer holds data in transit to batch writes or smooth rates, and losing it loses data.

## Tips & follow-ups

- Do the heap math: 10K objects × 2 KB = 20 MB is fine; 10 million objects is not.
- Follow-up: how do you handle a hot key on Redis Cluster? An L1 local cache is the most effective fix.
- Senior point: only put in L1 what cannot cause business errors when stale.
- **Common misconception:** adding a local cache is always better. It creates N copies that can diverge and are hard to debug.
