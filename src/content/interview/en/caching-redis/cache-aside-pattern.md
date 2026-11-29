---
title: "How does cache-aside work, and why does cache hit rate matter?"
level: junior
access: free
order: 120
subtopic: cache-basics
tags: [cache-aside, hit-rate]
posts: [cache-aside-va-invalidation]
related: [cache-write-strategies, cache-invalidation-delete-vs-update, cache-db-consistency-race, spring-cache-cacheable-redis]
---

## Short answer

With **cache-aside** (lazy loading), **the application manages the cache itself**: on read, ask the cache first; on a miss, read the DB and put the value in the cache with a TTL; on write, update the DB and **delete the key**. The **hit rate** (share of requests served by the cache) decides how much load the DB still carries and what average latency you get.

## 1. What does the read path look like?

```java
User get(long id) {
    String key = "user:" + id;
    User u = redis.get(key);
    if (u != null) return u;                          // hit
    u = userRepo.findById(id).orElse(null);           // miss -> DB
    if (u != null) redis.setex(key, ttlWithJitter(600), u);
    return u;
}
```

## 2. What do you gain and lose?

| Gain | Loss |
|---|---|
| Simple | The first request always misses |
| The cache holds only data actually read | A stale window between the DB write and the key delete |
| The cached value needn't match the table: store a pre-joined DTO | If the delete fails, stale data lives until the TTL |
| If Redis dies, it still works (slower), since the DB is the source of truth | |

## 3. Why do a few percent of hit rate matter?

**DB load = QPS × (1 − hit rate).**

| Hit rate | DB receives (at 100K QPS) |
|---|---|
| 99% | 1K QPS |
| 95% | 5K QPS (5×) |

A few percent can be the line between stable and a dead DB. Average latency ≈ `hit × t_cache + miss × t_db`.

## 4. What causes a low hit rate?

- **TTLs too short**.
- **Keys with varying parts** (timestamps, extra parameters).
- **Too little memory**, constant eviction.
- **Evenly spread data**, few hot keys.

## Summary

- Read: cache → miss → DB → set with TTL.
- Write: DB first, then delete the key.
- The DB is the source of truth; it survives Redis dying.
- DB load = QPS × (1 − hit rate).
- Measure hit rate per key type.

## Follow-up questions

- **Where do you measure hit rate?** `keyspace_hits`/`keyspace_misses` in `INFO stats`; alert on sudden drops. Measure per key type, since a nice overall rate can hide one type that misses badly.
- **Why delete the key instead of updating it on write?** Updates from two writers can be reordered; deletes are idempotent.
- **Trap:** "A high hit rate is enough." With wrong invalidation the cache still serves wrong data; correctness beats speed.

::::deep[A model answer of about 45 seconds]
> "Cache-aside means the application coordinates the cache and the DB itself. On read it asks Redis first; on a hit it returns, on a miss it reads the DB, writes to Redis with a jittered TTL, and returns. On write it updates the DB first and then deletes the key rather than updating it: updates can be applied out of order by two writers, and they waste RAM on data few people read. The upside is simplicity, caching only what's read, and still working off the DB if Redis dies. The downside is that the first read is always slow and there's a stale window; if deleting the key fails, stale data lives until the TTL, so I always set a TTL as a safety net and track hit rate per key type."
::::
