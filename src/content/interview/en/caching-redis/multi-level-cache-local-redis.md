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

A local cache (Caffeine) is fastest, but every pod keeps its own copy; Redis is shared. The usual read order is local L1, then Redis as L2, then the DB.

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

## 1. Choosing what goes in Caffeine and what goes in Redis

A shipping fee table has a few dozen rows, changes about once a week, and is read by every product page. Asking Redis costs 0.2–1 ms of network each time. Keeping it in the heap costs around 100 ns, so this kind of data suits Caffeine.

Carts and login sessions belong in Redis: every pod must see the same copy, and Redis can hold tens of GB while L1 is limited by the heap. Until you have measured Redis being slow or overloaded, use Redis alone and keep things simple.

## 2. Putting L1 in front of Redis

```java
Cache<String, Product> l1 = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(10))
    .build();
Product p = l1.get(key, k -> redisOrDb(k));   // merges loads of the same key
```

`maximumSize` keeps the heap from growing without limit. When many threads in a pod ask for the same missing key, only one of them loads it.

## 3. Clearing L1 on every pod when data changes

Pod A updates a shipping fee and clears its own L1, while the other pods keep serving the old one. The simplest answer is a short TTL, 5–30 seconds. If that is too slow, do this in order:

1. Update the DB.
2. Delete the key in Redis.
3. Publish an event through Pub/Sub or Kafka so every pod clears its L1.

Publish before deleting from Redis and the pods will load the old copy again. Pub/Sub can drop messages, so keep the TTL.

## Follow-up questions

- **A very hot key on Redis Cluster?** A local L1 is the most effective relief.
- **What should never go into L1?** Anything where stale data breaks the business: stock, balances.
- **Trap:** Put everything in L1 and one user reloading a page can see two different prices, depending on which pod answers.
