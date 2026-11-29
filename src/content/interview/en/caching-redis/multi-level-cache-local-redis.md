---
title: "When should you use an in-JVM local cache instead of (or alongside) Redis?"
level: senior
access: pro
order: 150
subtopic: cache-basics
tags: [local-cache, caffeine, multi-level-cache]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-db-consistency-race, redis-latency-hot-key-big-key, cache-avalanche-breakdown]
---

## Short answer

A **local cache** (Caffeine) is the fastest, around a hundred nanoseconds with no network hop, but **every pod keeps its own copy**, so invalidation is hard and it costs heap. Use it for **small, very read-heavy data that tolerates a few seconds of staleness**: config, catalogs, extremely hot keys. **Redis** is the **shared** cache for larger data or data that must be more consistent across instances. The two often go together: **L1 local, L2 Redis, L3 DB**.

## 1. How do the two caches differ?

| Aspect | Local (Caffeine) | Redis |
|---|---|---|
| Latency | ~100 ns | 0.2–1 ms (network) |
| Capacity | Bounded by heap, affects GC | Tens of GB, separate from the app |
| Consistency across pods | One copy per pod | One shared copy |
| When Redis dies | Still serves | Cache gone |

## 2. What does L1 look like?

```java
Cache<String, Product> l1 = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(10))
    .recordStats()
    .build();
Product p = l1.get(key, k -> redisOrDb(k));   // merges concurrent loads of one key
```

Heap estimate: 10K objects × 2 KB = 20 MB is fine; 10 million objects isn't.

## 3. How do you invalidate L1 across pods?

- **Short TTLs** (5–30 seconds): the simplest.
- **Broadcast events** via Redis Pub/Sub or Kafka so every pod deletes the key. Pub/Sub can drop messages, so **keep the TTL**.
- **Client-side caching** (Redis 6+, tracking): the server sends invalidations to clients that read a key.

## 4. How is a cache different from a buffer?

- A **cache** keeps a copy for fast re-reads; **dropping it is still correct**.
- A **buffer** holds data in transit to batch writes or smooth rates; **losing it loses data**.

## Summary

- L1 local is very fast, one copy per pod.
- L2 Redis is shared, over the network.
- L1 only for small, hot, staleness-tolerant data.
- Invalidate L1 with short TTLs + events.
- Measure heap before growing L1.

## Follow-up questions

- **How do you handle a hot key on Redis Cluster?** An L1 local cache is the most effective fix.
- **What shouldn't go in L1?** Anything where stale data breaks business rules (stock, balances).
- **Trap:** "Adding a local cache is always better." It creates N copies that can diverge and are hard to debug.
