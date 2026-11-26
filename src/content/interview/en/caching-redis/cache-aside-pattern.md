---
title: "How does cache-aside work, and why does cache hit rate matter?"
level: junior
access: free
order: 10
tags: [cache-aside, hit-rate]
posts: [cache-aside-va-invalidation]
related: [cache-write-strategies, cache-invalidation-delete-vs-update, cache-db-consistency-race]
---

## Short answer

With cache-aside (lazy loading) the application manages the cache itself: on read it checks the cache first, and on a miss it reads the DB and stores the value with a TTL; on write it updates the DB and then deletes the key. Hit rate is the share of requests served from cache; it decides how much load still reaches the DB and what your average latency is.

## Deep dive

The standard read path:

```java
User get(long id) {
    String key = "user:" + id;
    User u = redis.get(key);
    if (u != null) return u;                 // hit
    u = userRepo.findById(id).orElse(null);  // miss -> DB
    if (u != null) redis.setex(key, ttlWithJitter(600), u);
    return u;
}
```

Pros: simple, the cache only holds data that is actually read, and if Redis dies the system still works (slower) because the DB is the source of truth. Cons: the first request always misses, and there is a stale window between writing the DB and deleting the key.

Why hit rate matters: DB load = QPS × (1 − hit rate). At 100K QPS, a 99% hit rate sends 1K QPS to the DB; drop to 95% and the DB gets 5K QPS, five times more. A few percentage points can be the line between stable and a DB meltdown. Average latency is roughly `hit × t_cache + miss × t_db`.

Low hit rates usually come from TTLs that are too short, keys containing volatile parts (timestamps, extra parameters), memory too small so eviction never stops, or data with a flat access distribution (few hot keys).

## Tips & follow-ups

- Bring numbers: track `keyspace_hits`/`keyspace_misses` from `INFO stats` and alert on sudden drops.
- Typical follow-ups: why delete the key instead of updating it on write; when to use read-through/write-through.
- Senior point: measure hit rate per key family, because a healthy global number can hide one family that misses badly.
- **Common misconception:** a high hit rate is enough. The cache can still serve wrong data if invalidation is wrong; correctness beats speed.
