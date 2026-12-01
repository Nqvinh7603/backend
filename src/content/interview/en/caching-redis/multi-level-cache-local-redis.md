---
title: "When should you use an in-JVM local cache instead of (or alongside) Redis?"
level: mid
access: pro
order: 160
subtopic: cache-basics
tags: [local-cache, caffeine, multi-level-cache]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-db-consistency-race, redis-latency-hot-key-big-key, cache-avalanche-breakdown]
quiz:
  question: "6 pods use Caffeine (L1) in front of Redis (L2). An admin changes a config and pod A clears its L1. What about the other five pods?"
  options:
    - "They are cleared too, since Caffeine syncs across pods"
    - "They keep the old copy until the L1 TTL ends or an invalidation event arrives"
    - "They re-read from Redis at once, since Redis is the shared L2"
    - "They raise an error because L1 and L2 no longer match"
  answer: 1
  why: "Each pod keeps its own L1 copy in heap and nothing syncs it. You must publish an event (Pub/Sub, Kafka) and keep the L1 TTL short, because Pub/Sub can lose messages."
---

## Short answer

A **local cache** (Caffeine) is the fastest, with no network hop, but **each pod keeps its own copy**; **Redis** is a cache **shared** across instances. The two usually work together: **L1 local, L2 Redis, L3 DB**.

```mermaid
flowchart TD
  R["Request"] --> L1{"L1 Caffeine<br/>~100 ns"}
  L1 -->|"miss"| L2{"L2 Redis<br/>0.2–1 ms"}
  L2 -->|"miss"| DB["L3 DB"]
  W["Data changes"] -->|"Pub/Sub or Kafka"| L1
```

**3 points to say:**

1. **L1 only for small, very read-heavy data that tolerates a few seconds of staleness**: config, catalogs, extremely hot keys.
2. Invalidating L1 across pods: **short TTL** (5–30 seconds) plus **events** over Pub/Sub; Pub/Sub can drop messages, so keep the TTL.
3. L1 costs **heap** and affects GC: measure heap before growing L1.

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

## Follow-up questions

- **How do you handle a hot key on Redis Cluster?** An L1 local cache is the most effective fix.
- **What shouldn't go in L1?** Anything where stale data breaks business rules (stock, balances).
- **Trap:** "Adding a local cache is always better." It creates N copies that can diverge and are hard to debug.
