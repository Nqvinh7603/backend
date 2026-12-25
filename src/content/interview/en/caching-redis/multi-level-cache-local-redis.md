---
title: "When should you use an in-JVM local cache instead of (or alongside) Redis?"
level: mid
access: pro
order: 180
subtopic: cache-basics
tier: extended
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
  wrong:
    - "Caffeine is a cache inside each JVM's heap, with no network sync between pods."
    - "The other five pods still have the entry in L1, so they reply from L1 and never ask Redis."
    - "Nothing compares L1 with L2, so the pods quietly serve the old copy instead of raising an error."
---

## Short answer

A **local cache** (Caffeine) is fastest because it skips the network, but **every pod keeps its own copy**; **Redis** is a **shared** cache. They are usually stacked: **L1 local, L2 Redis, then the DB**.

```mermaid
flowchart TD
  R["Request"] --> L1{"L1 Caffeine<br/>~100 ns"}
  L1 -->|"miss"| L2{"L2 Redis<br/>0.2–1 ms"}
  L2 -->|"miss"| DB["DB"]
  W["Data changes"] -->|"Pub/Sub, Kafka"| L1
```

**3 points to say:**

1. L1 only for small, read-heavy data that may be seconds stale.
2. Clear L1 on every pod with events, plus a short TTL.
3. L1 costs heap and affects GC.

## 1. How do the two caches differ?

Like each person's own desk drawer (L1) and the office's shared filing cabinet (L2).

| | Local (Caffeine) | Redis |
|---|---|---|
| Speed | ~100 ns | 0.2–1 ms (network) |
| Capacity | limited by heap | tens of GB |
| Across pods | one copy per pod | one shared copy |

## 2. How do you write L1?

```java
Cache<String, Product> l1 = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(10))
    .build();
Product p = l1.get(key, k -> redisOrDb(k));   // merges loads of the same key
```

## 3. How do you clear L1 across many pods?

- A short TTL (5–30 seconds): the simplest.
- Publish an event through Redis Pub/Sub or Kafka so every pod deletes the key. Pub/Sub can drop messages, so keep the TTL too.

## Follow-up questions

- **A very hot key on Redis Cluster?** A local L1 is the most effective relief.
- **What should never go into L1?** Anything where stale data breaks the business: stock, balances.
- **Trap:** "Adding a local cache is always better." It creates many copies that can drift apart and are hard to debug.
