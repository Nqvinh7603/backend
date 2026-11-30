---
title: "What is a cache TTL? What goes wrong when it is too short or too long, and how do you choose it?"
level: junior
access: pro
order: 130
subtopic: cache-basics
tags: [cache, ttl, stale-data, stampede]
posts: [cache-aside-va-invalidation, su-co-cache-avalanche-breakdown-penetration]
related: [redis-ttl-expiration-eviction, cache-avalanche-breakdown, cache-invalidation-delete-vs-update, cache-aside-pattern]
---

## Short answer

A **TTL** (time to live) is the **maximum lifetime** of an entry: once it expires the cache treats it as absent, and the next read must fetch from the source. A TTL that is **too short**: low hit rate, **the DB carries almost the full load**, and **stampedes** when hot keys expire. **Too long**: **stale data** lives on when an invalidation fails, and memory fills with keys nobody reads. Choose the TTL from the business's **acceptable staleness**, treat it as a **safety net** behind active invalidation, and **add jitter**.

## 1. What breaks when it is too short or too long?

| | TTL too short | TTL too long |
|---|---|---|
| Hit rate | Low | High |
| DB load | Barely reduced | Low |
| Stale data | Little | Stale for long when a key delete fails |
| Memory | Small | Full of "cold" keys; eviction pushes hot keys out |
| Typical incident | A stampede when a hot key expires | Customers see an old price all day |

## 2. How do you choose the number?

1. **Ask the business**: how stale may the data be? A product catalogue a few minutes, configuration tens of seconds, an account balance **not cached**.
2. **Delete actively on write** (cache-aside: write the DB, then delete the key); the TTL only covers a failed delete.
3. **Compare with read frequency**: a key read once an hour with a 5-minute TTL has a hit rate near 0, so the cache is useless.
4. **Measure**: hit rate per key type, reloads per second, the share of stale entries when sampling against the DB.

## 3. What do jitter and early refresh solve?

```java
Duration ttl = Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)); // 9–11 minutes
redis.opsForValue().set(key, value, ttl);
```

- **Jitter**: keys loaded together (after a deploy, a warm-up) don't expire together → no **avalanche**.
- **Early refresh** (refresh-ahead): when little time is left, **one** request reloads in the background while others keep reading the old copy → a hot key is never "empty".
- **Soft TTL + hard TTL**: past the soft TTL serve the old copy and reload in the background; only past the hard TTL must you read the source. When the DB fails you still have an old copy to serve.

## Summary

- TTL = maximum lifetime, a safety net rather than the main update mechanism.
- Too short: the DB carries the load, stampedes; too long: stale data, full memory.
- Choose by acceptable staleness, plus active deletes on write.
- Always add jitter; refresh hot keys early.

## Follow-up questions

- **Can you skip the TTL?** Only when invalidation is fully reliable (CDC) and you have `maxmemory` + eviction; in practice still keep a long TTL.
- **When do you use a sliding TTL (extended on every read)?** Sessions, carts: keep what is in use; not for data that must be refreshed, because a hot key would never expire.
- **Trap:** "A short TTL means data is always fresh." It is still stale until the TTL ends; to be right right after a write you must delete the key actively.

::::deep[Probabilistic early refresh (XFetch) without a lock]
Instead of waiting for expiry, each request decides whether to reload early, with a probability that rises as expiry approaches:

```java
// delta: how long the last reload took (ms); beta ~ 1.0; expiryAt: expiry time (ms)
boolean refreshEarly = System.currentTimeMillis()
        - delta * beta * Math.log(ThreadLocalRandom.current().nextDouble()) >= expiryAt;
```

`log(random)` is negative, so the left side adds a random amount proportional to the reload time: keys that are slow to load are refreshed earlier. Across thousands of requests, usually only a few reload before expiry, and nobody sees an empty cache. Store `delta` and `expiryAt` alongside the value in the cache.
::::
