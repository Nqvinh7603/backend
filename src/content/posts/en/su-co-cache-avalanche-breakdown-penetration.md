---
title: "Cache failures: avalanche, breakdown, penetration, hot keys and big keys"
description: "A job loads a million keys at midnight, they all expire exactly one hour later, and the database goes down. A walk through each way requests can slip past the cache, the fix for each one, and the fixes that sound right but do nothing."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [cache-avalanche, cache-stampede, cache-penetration, bloom-filter, hot-key, eviction-policy]
---

> **Caching** series: [1. Cache-aside and invalidation](/en/posts/cache-aside-va-invalidation) · **2. Cache failures: avalanche, breakdown, penetration** · [3. Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review)

:::summary
When the cache absorbs 99% of reads, the database behind it is only used to 1%, so losing the cache takes the database down too. Add a random amount to every key's lifetime, let only one request per key do the loading, and stop ids that don't exist before they reach the database. For a key that is too hot, keep a copy in the service's own memory.
:::

::::sheet
### Cache avalanche, breakdown and penetration compared
When the cache absorbs 99% of reads, the database is only used to 1%, so losing the cache takes it down too.

| Incident | What happens |
| --- | --- |
| Avalanche | Cache down, or many keys expire together |
| Breakdown | One hot key expires |
| Penetration | Key exists in neither cache nor DB |

### Preventing a cache avalanche with TTL jitter
A million keys loaded at 00:00 with `TTL = 3600` all expire at 01:00, so add or subtract a random amount (**jitter**). If Redis itself goes down, you need failover and a limit on DB queries.

```java
ttlWithJitter(600, 0.1)
// -> [644, 623, 553, 645, 651]
// expiry spread over 540–660 seconds
```

### Preventing a cache breakdown with single-flight
When a hot key expires, thousands of requests run the same heavy query. **Single-flight** lets only one of them load it, so 100 threads calling Caffeine's `cache.get(key, loader)` cause a single DB call.

```mermaid
flowchart TD
  A{"Hot key expires"} -->|"Known keys"| B["Background refresh, no TTL"]
  A -->|"Whole cluster"| C["Mutex on Redis"]
  A -->|"Within one JVM"| D["Single-flight in Caffeine"]
  A -->|"No locks"| E["XFetch early reload"]
```

### Preventing cache penetration with a Bloom filter
An id that doesn't exist leaves nothing to cache, so every request reaches the DB. A **Bloom filter** answers "definitely not" or "maybe", and takes just 1.14 MB for 1 million ids at a 1% error rate.

- The API rejects malformed ids
- A Bloom filter blocks random ids
- Store the answer "not found" for 30–60 seconds

### Handling hot keys, big keys and maxmemory in Redis
A key always lives on one node, so a hot key overloads that node and adding nodes doesn't help. A big key of several MB makes other commands wait, because Redis runs commands on one thread.

| Problem | Fix |
| --- | --- |
| Hot key | Keep a short-lived copy in the service |
| Big key | Split it, delete with `UNLINK` |
| `maxmemory` is full | Set `allkeys-lru` or `allkeys-lfu` |

### Remember
- Redis restarting empty can take the DB down a second time.
- Redis Cluster spreads keys evenly, but not the load.
- A Bloom filter never misses a real id and can't delete items.
- The default `noeviction` rejects writes when memory is full.
### Interview points
- How do avalanche, breakdown and penetration differ? → Many keys expire, one hot key expires, the key doesn't exist.
- How do you handle a hot key expiring? → Single-flight, plus a refresh job or a Redis lock.
- What is the downside of caching nulls? → Every fake id takes up a key.
### Common mistakes
- Trusting `@Cacheable(sync = true)` to stop stampedes across instances.
- Using `disableCachingNullValues()`, so fake ids always reach the DB.
- Using `volatile-*` when keys have no TTL, so a full Redis returns OOM errors.
::::

::::lab
**Task:** Protect MiniWallet's `GET /accounts/{id}/balance` (Phase 2) from breakdown, avalanche and penetration.

**Write yourself:** single-flight, jitter, caching `NOT_FOUND` in `BalanceQueryService` · **Agent may help with:** the query counter, a concurrent test harness.

1. Count DB queries; add `pg_sleep(0.1)` to the balance query to stand in for a heavy query.
2. Delete key `balance:v1:1`, fire 200 concurrent `GET /accounts/1/balance`, print the query count and the time.
3. Add single-flight: one request per key loads from the DB, the others wait for its result. Rerun step 2.
4. Make the TTL 60 seconds ±10%; write 1000 keys and print the smallest and largest TTL.
5. Call `GET /accounts/999/balance` 100 times, count queries; cache `NOT_FOUND` for 30 seconds and count again.

### What you should see
```text
no single-flight : 200 concurrent GET -> {200=200} | DB queries = 200 | 2235 ms
single-flight    : 200 concurrent GET -> {200=200} | DB queries = 1 | 196 ms
no jitter : 1000 keys, TTL min = 59 s, max = 60 s, distinct expiry seconds = 2, busiest second = 953 keys
jitter    : 1000 keys, TTL min = 54 s, max = 66 s, distinct expiry seconds = 13, busiest second = 98 keys
no null caching : 100 GET /accounts/999/balance -> {404=100} | DB queries = 100
cache NOT_FOUND : 100 GET /accounts/999/balance -> {404=100} | DB queries = 1 | ttl = 29 s
```

### Break it
Create 4 `BalanceQueryService` objects (standing in for 4 instances) sharing Redis and the DB, and split the 200 requests across them: the DB gets 4 queries. In-memory single-flight only merges within one JVM; the whole cluster needs a mutex in Redis.

### Questions the agent asks you
- The request loading from the DB hangs for 30 seconds: what happens to the 199 waiting ones?
- With random ids, does caching `NOT_FOUND` still help, and what does a Bloom filter add?
- Account 999 is opened just after `NOT_FOUND` was cached: what then?
::::

To make the shop fast in the morning, the team has a job load 1 million products into Redis at 00:00, each key with a lifetime of 3600 seconds. The trial run looks good. At exactly 01:00 all million keys disappear, and 10,000 requests a second fall straight onto a database that normally sees about 100 queries a second. Connections run out, requests time out, clients resend, and the database goes down.

There is no bug in the code. The cache had been absorbing 99% of the reads for so long that nobody noticed the database had never carried the full load.

## Cache avalanche: many keys expire at the same time

The incident above is called a cache avalanche. Fix it where the lifetime is set, by adding or subtracting a random amount so expiries spread out:

```java
static long ttlWithJitter(long baseSeconds, double jitterRatio) {
    long spread = (long) (baseSeconds * jitterRatio);
    return baseSeconds + ThreadLocalRandom.current().nextLong(-spread, spread + 1);
}
// ttlWithJitter(600, 0.1) -> [644, 623, 553, 645, 651]: expiries spread over 540–660 s
```

There is a worse form, where Redis itself goes down. Replicas and failover make the outage shorter, but for those few dozen seconds the database still needs protection. Limit how many cache-miss queries may run at once, say 50, and fail the rest early. Some customers seeing an error is better than all of them seeing one.

Be careful when Redis comes back, too. It may be empty, and opening all the traffic at once takes the database down a second time. Load the common keys first, then open up gradually.

## Cache breakdown (stampede): one hot key expires

The home page data sits in a single key, and every visitor reads it. If it expires at peak time, thousands of requests find the cache empty and all run the same heavy query. This is called a breakdown, or a stampede.

You only need one request to do the loading while the others wait for its result. Caffeine has this built in:

```java
Cache<Long, Product> local = Caffeine.newBuilder()
        .expireAfterWrite(Duration.ofSeconds(2))   // hot key: Redis sees a few reads/s per pod
        .build();
Product p = local.get(id, productRepo::load);     // single-flight: 100 threads miss -> 1 load
// naive check-then-put, 100 threads: DB calls = 100
// cache.get(key, loader), 100 threads: DB calls = 1
```

It works within one JVM. With 50 pods you still get 50 loads, which most databases can take. If a key is very expensive to load, add a lock in Redis, `SET lock:key token NX PX 3000`, so only one pod in the cluster does it. For the few keys you know will be hot, such as the home page or flash sale items, don't set a lifetime at all. Have a job overwrite them every few seconds.

Many people add `@Cacheable(sync = true)` and think that is enough. With Caffeine it does what we just described. With a `RedisCacheManager` in its default setup there is no lock at all, and the requests still go and load together.

## Cache penetration: requests for ids that don't exist

Call `/products/999999999` and it isn't in the cache or in the database, and since there is nothing to store, the next call goes to the database again. One bot trying random ids is enough to make the cache useless. This is called cache penetration.

Reject malformed ids right at the API. For a well-formed id that doesn't exist, store the answer "not found" for 30 to 60 seconds. If the bot uses a new id every time, that isn't enough, and it also fills Redis with useless keys. Then use a Bloom filter, a very small structure that knows for certain which ids have never existed: 1 million ids with a 1% error rate take just 1.14 MB. It can't remove items, so rebuild it now and then.

## Hot keys, big keys and maxmemory-policy in Redis

Redis Cluster spreads keys over many machines, but a single key still lives on one of them. When the whole country looks at one product, that machine is overloaded, and buying more doesn't help. Such a key is called a hot key. The 2-second Caffeine copy above handles this case as well, at the cost of showing an old price for up to 2 more seconds.

A key whose value is several MB is called a big key, and it makes every other command wait each time someone reads it. Split it up, and delete it with `UNLINK` instead of `DEL`.

Finally, check `maxmemory-policy`. The default refuses writes when memory is full. If Redis is only a cache, set `allkeys-lru` or `allkeys-lfu`.

## Exercises

### Exercise 1: Prepare the cache for a 30,000 request/s flash sale

50 products go on sale at 20:00, with 30,000 requests a second expected on the product page. The database can take 2,000 queries a second and the service has 40 pods. How do you prepare the cache?

::::deep[Solution to Exercise 1]
1. At 19:50 a job loads the 50 products into Redis with no expiry, then overwrites them every 5 seconds. Nothing expires during the sale.
2. Each pod keeps a 2-second Caffeine copy, read with `cache.get(key, loader)`. 40 pods × 50 keys × 0.5 loads a second is 1,000 Redis reads instead of 30,000.
3. Any id outside those 50 gets a 404 right away, without touching the database.
4. At most 50 cache-miss queries run at once.
5. Stock is never taken from the cache. Use `UPDATE ... WHERE stock > 0` or `DECR`.
::::

### Exercise 2: Review @Cacheable(sync = true) on RedisCacheManager

An AI reports "protected from stampedes and penetration" after configuring `RedisCacheManager` with `disableCachingNullValues()` and `@Cacheable(value = "product", sync = true, unless = "#result == null")`. The service runs 30 pods and a bot is trying random ids. Where is that report wrong?

::::deep[Solution to Exercise 2]
It doesn't even run yet: `sync = true` can't be combined with `unless`, and Spring throws `IllegalStateException` on the first call. Remove `unless`.

After that the stampede is still there, because with Redis in its default setup `sync` locks nothing. Put Caffeine's `get(key, loader)` in front and add a Redis lock for the few keys that are expensive to load.

Penetration isn't blocked at all. Not storing nulls means every id the bot sends goes to the database. Check the id format and allow nulls to be cached for 30 seconds. If there are too many random ids, add a Bloom filter holding every id that exists.
::::

## Useful phrases for interviews

- "A 99 percent hit rate means the database is only sized for one percent of the traffic, so losing the cache is an outage, not a slowdown."
- "We add jitter to every TTL so keys loaded together don't expire together."
- "Single-flight collapses concurrent misses into one load per key, but only within a single instance."
- "For the handful of really hot keys, we don't expire them at all; a background job refreshes them."
- "A Bloom filter in front of the cache answers 'definitely not here', which stops random-id attacks for about ten bits per id."
- "Adding nodes doesn't fix a hot key, because one key always lives on one node; we put a short-lived local cache in front of it."
- "We delete big keys with UNLINK, so the memory is freed on a background thread."
- "For a Redis that's purely a cache, I'd use allkeys-lfu; volatile policies can end in OOM errors if keys have no TTL."
