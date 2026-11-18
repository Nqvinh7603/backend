---
title: "Cache failures: avalanche, breakdown, penetration, hot keys and big keys"
description: "Six failures that turn the cache from a shield into a weak spot: the cache going down, many keys expiring at once, a hot key expiring, keys that don't exist, keys that are too hot, values that are too big. Causes, fixes (jitter, single-flight, null caching, Bloom filters, local caches) and eviction policies."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [cache-avalanche, cache-stampede, cache-penetration, bloom-filter, hot-key, eviction-policy]
---

> **Caching** series: [1. Cache-aside and invalidation](/en/posts/cache-aside-va-invalidation) · **2. Cache failures: avalanche, breakdown, penetration** · [3. Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review)

[Post 1](/en/posts/cache-aside-va-invalidation) was about the cache being **wrong**. This one is about the cache **failing to absorb the load**: traffic the cache should soak up lands on the database instead, and the database falls over even though the code has no bug. A 99% hit rate means the database was only sized for 1% of the load, so the more a system leans on its cache, the worse these failures get.

How Redis stores data, expires keys, persists, replicates and shards is explained in the [Redis series](/en/posts/redis-ben-trong-vi-sao-nhanh).

Read first: post 1 of this series, especially the parts on cache-aside and TTLs.

| Failure | What happens | Main fixes |
| --- | --- | --- |
| Avalanche (cache down) | the whole cache cluster dies under high load | HA cluster, circuit breaker, rate limiting, warm-up |
| Avalanche (mass expiry) | a huge number of keys expire at the same moment | TTL + jitter |
| Breakdown | one **hot** key expires, thousands of requests miss at once | no expiry + background refresh, mutex, single-flight |
| Penetration | the key is in neither the cache **nor** the database | cache empty values, validation, Bloom filter |
| Hot key | a few keys get most of the traffic, all on one node | replicate the key, local cache |
| Big key | a multi-MB value causes timeouts and saturates the network | compress, split, use a different store |

## 1. Cache avalanche: the cache goes down under load

The cache can't serve (a node dies, a bad config, a network partition) right when traffic is high. With cache-aside, a database sized for 1–5% of the load now gets 100%: the pool drains, requests time out, client retries add even more load, and the database goes down. When the cache comes back, it's **empty**, so the database keeps getting hammered until the cache refills.

```mermaid
flowchart LR
  U[10,000 req/s] --> App
  App -->|GET| R[(Redis cluster)]
  R -.-x|down| App
  App ==>|10,000 queries/s<br/>instead of 100| DB[(Database)]
  DB -.-> X[pool exhausted,<br/>timeouts, down]
```

Fixes:

- **A highly available cache**: Redis Sentinel (primary + replica with automatic failover) or Redis Cluster (shards, each with replicas). Losing a node costs part of the keyspace or a few seconds of failover, not the whole cache.
- **Protect the database**: a rate limit or bulkhead in front of it (cap concurrent queries coming from the cache-miss path), a **circuit breaker** around Redis calls (while Redis is failing, don't wait for a timeout on every request), and fail fast or degrade non-essential features to default data rather than letting everything die together.
- **Cache recovery**: enable persistence (RDB snapshots, AOF) so a restarted node comes back with data; **warm up** hot keys before opening traffic; use multiple cache tiers (an L1 local cache absorbs the hottest data while Redis is away).

:::pitfall[A cache that restarts empty can kill the database a second time]{level=senior}
After an incident, the team restarts Redis and reopens traffic straight away. The cache is empty, so the hit rate is 0%, the whole load hits a database that has only just recovered, and it goes down again. Before reopening: reload from RDB/AOF, run a warm-up job for the hot keys (taken from metrics or access logs), and ramp traffic up gradually (canary, increasing percentages) while a bulkhead caps concurrent cache-miss queries to the database.
:::

## 2. Cache avalanche: many keys expire at the same time

The second form doesn't need the cache to die: **a huge number of keys expire at the same moment**. A typical cause is a warm-up job that loads a million keys at 00:00 with the same `TTL = 3600`, so at exactly 01:00 they all vanish and all their reads hit the database. Or a deploy flushes the cache, every key is reloaded within a few minutes, and they keep expiring together from then on.

The fix: **spread the expiry times** with random jitter around the base TTL.

```java
static long ttlWithJitter(long baseSeconds, double jitterRatio) {
    long spread = (long) (baseSeconds * jitterRatio);
    return baseSeconds + ThreadLocalRandom.current().nextLong(-spread, spread + 1);
}
// ttlWithJitter(600, 0.1) -> [644, 623, 553, 645, 651]: expiries spread over 540–660 seconds
```

With Spring Cache on Redis, Spring Data Redis 3.2+ lets you compute the TTL per entry with a `TtlFunction`:

```java
RedisCacheConfiguration.defaultCacheConfig()
    .entryTtl((key, value) -> value == null
        ? Duration.ofSeconds(30)                                        // empty entry: short
        : Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)));  // 10 min ± 10%
```

:::pitfall[`TtlFunction` gets `value = null` under `@Cacheable(sync = true)` on Redis]{level=senior}
In Spring Data Redis 3.4, `RedisCache.put` passes the real value to the `TtlFunction`, but the `get(key, valueLoader)` path that `@Cacheable(sync = true)` uses passes `null`. A TTL function that depends on the value ("short TTL for null") gives every entry loaded through `sync = true` the null-branch TTL. Pure jitter is unaffected. Write a test against the exact version you run before relying on this behaviour.
:::

## 3. Cache breakdown: a hot key expires

It differs from an avalanche in scale: just **one** key, but a **hot** one (the home page, a flash-sale product, config read on every request). When it expires, thousands of requests reading it miss within the same millisecond, and **all** of them run the reload query. A 200 ms query times 2,000 copies is enough to overload the database. This is also called a **cache stampede** or a **thundering herd** (on a single key).

I measured it with a Caffeine cache and 100 virtual threads missing the same key at once, with a loader that simulates a 200 ms query:

```
naive check-then-put, 100 threads: DB calls = 100
cache.get(key, loader), 100 threads: DB calls = 1
```

Fixes:

**(a) Don't expire hot data; refresh it in the background.** Hot keys have no TTL (or a very long one); a scheduled job reads the database and overwrites the value **before** it gets stale. Requests never see a miss.

```mermaid
flowchart LR
  Job[Background job<br/>every 30 seconds] -->|read| DB[(DB)]
  Job -->|SET overwrite| R[(Redis<br/>hot keys, no TTL)]
  App[App: cache-aside] -->|GET| R
  App -->|write-around| DB
```

**(b) A mutex: only one request reloads.** A request that misses tries to take a lock with `SET lock:key token NX PX 3000`. Whoever gets it reads the database and repopulates; the others wait briefly and re-read the cache, or return the old value if there is one (see how to write the lock correctly in [post 3](/en/posts/redis-distributed-lock-review)).

**(c) Single-flight inside the JVM.** Collapse concurrent misses on the same key within one instance into **one** load, with the other threads waiting on a shared `CompletableFuture`:

```java
final class SingleFlight<K, V> {
    private final ConcurrentHashMap<K, CompletableFuture<V>> inFlight = new ConcurrentHashMap<>();

    V load(K key, Supplier<V> loader) {
        var mine = new CompletableFuture<V>();
        var existing = inFlight.putIfAbsent(key, mine);
        if (existing != null) return existing.join();      // someone is already loading: wait for it
        try {
            V v = loader.get();
            mine.complete(v);
            return v;
        } catch (RuntimeException e) {
            mine.completeExceptionally(e);                   // waiters get the error instead of hanging
            throw e;
        } finally {
            inFlight.remove(key, mine);
        }
    }
}
// 200 virtual threads missing "product:1" at once -> loads = 1
```

Caffeine does this out of the box: `cache.get(key, loader)` guarantees one loader per key at a time, and `refreshAfterWrite` reloads asynchronously while still serving the old value (stale-while-revalidate).

**(d) Probabilistic early expiration.** The *XFetch* algorithm: a request reloads early if `now − delta × beta × ln(random()) ≥ expiry` (`delta` is how long the last load took), so the probability rises as expiry approaches and usually only a handful of requests reload, with no lock.

:::tradeoff[Background refresh, mutex, single-flight or probabilistic early expiry]{level=senior}
- **No TTL + background refresh**: requests never miss; costs a job, and you need to know which keys are hot. Good for a small, stable set of hot keys (home page, config).
- **Mutex in Redis**: works across the **whole cluster**, one load only; but other requests wait or get stale data, and every miss pays an extra round-trip for the lock.
- **Single-flight in the JVM** (Caffeine `get(key, loader)`): no infrastructure, practically free; but per instance, so 50 pods still means 50 loads.
- **XFetch**: no lock, no waiting; a few requests reload early, and you store `delta` and the expiry time next to the value.
- Usually combined: single-flight in the JVM always on, plus background refresh or a mutex for the few truly hot keys.
:::

:::pitfall[`@Cacheable(sync = true)` doesn't prevent a stampede across instances]{level=senior}
`sync = true` only means "call `cache.get(key, loader)`"; whether that prevents a stampede depends on the cache underneath. With Caffeine it's per-key single-flight, but only inside one JVM. With `RedisCacheManager` in Spring Data Redis 3.x, the default (non-locking) writer doesn't synchronize anything, so concurrent requests still all load; the locking writer (`RedisCacheWriter.lockingRedisCacheWriter`) locks per **cache name** (`<cacheName>~lock`), serializing every write to that cache rather than locking per key. For hot keys across many pods, build a per-key mutex or a background refresh yourself.
:::

## 4. Cache penetration: keys that don't exist

A request asks for something that is in **neither** the cache nor the database: `GET /products/-1`, random ids generated by a bot, or a deleted product. Cache-aside only populates when the database returns something, so every such request misses the cache, goes to the database, finds nothing, and does the same next time. An attacker only needs to send random ids to go straight through the cache (hence "penetration") and hit the database.

Fixes:

1. **Cache an empty value**: when the database finds nothing, still store a special value (`""`, `0`, `NullValue`) with a **short TTL** (30–60 seconds), so it doesn't take memory for long and a record created later shows up soon.
2. **Validate requests**: reject ids with the wrong format, negative or out of range, or with an invalid signature at the API, before touching the cache.
3. **Bloom filter**: a probabilistic structure that answers "**definitely not present**" or "**possibly present**". No false negatives, and false positives at a rate you choose. Put it in front of the cache: "definitely not present" means an immediate 404.

Sizing: for `n` elements and false-positive rate `p`, the number of bits is `m = −n·ln p / (ln 2)²` and the number of hash functions is `k = (m/n)·ln 2`. I implemented a simple `BitSet`-based Bloom filter with a million ids and `p = 1%`, then probed a million ids that don't exist:

```
bloom m=9585059 bits (1.14 MB), k=7, false positive rate=0.0101, no false negatives=true
```

1.14 MB for a million ids: much cheaper than caching a million empty keys. On Redis, the RedisBloom module (`BF.RESERVE`, `BF.ADD`, `BF.EXISTS`) ships with Redis Stack and with Redis 8; on the JVM there's Guava's `BloomFilter`.

:::tradeoff[Caching empty values or a Bloom filter]{level=senior}
- **Caching empty values**: simple, and self-correcting when the record is created later (it shows up after the short TTL). But every junk id takes a key; an attacker sending 10 million different ids gives you 10 million junk keys, and the first request for each still reaches the database.
- **Bloom filter**: blocks an entire space of random ids with fixed memory. But it must be fully loaded from the database, updated on every insert, it **can't delete** elements (you need a counting Bloom filter or periodic rebuilds), and about 1% of junk requests still get through.
- Usually both, plus validation: validation stops obvious junk, the Bloom filter stops random ids, and short-lived empty entries absorb what slips through.
:::

:::pitfall[`disableCachingNullValues()` opens the door to penetration]{level=senior}
The course's sample Redis cache config uses `RedisCacheConfiguration...disableCachingNullValues()`. With it, a `@Cacheable` method returning `null` makes `RedisCache.put` throw `IllegalArgumentException` ("does not allow 'null' values"), so people add `unless = "#result == null"`, and the result is that **every non-existent id hits the database every time**. If an endpoint can be called with arbitrary ids, allow null caching (Spring stores a `NullValue` sentinel) with a short TTL, or block with a Bloom filter or validation first.
:::

## 5. Hot keys: a few keys pile onto one node

Redis Cluster maps keys to 16,384 slots (`CRC16(key) mod 16384`), each slot lives on one node, so a key always lives on **one** node. If `product:34` and `product:88` get 80% of the traffic and both sit on node 1, node 1 is overloaded while nodes 2 and 3 are idle. Adding nodes doesn't help.

```mermaid
flowchart LR
  App -->|80% of traffic| N1[Node 1<br/>product:34, product:88]
  App -->|10%| N2[Node 2]
  App -->|10%| N3[Node 3]
```

Fixes:

- **Replicate hot keys**: store `product:34#1` … `product:34#N` across nodes (different suffixes land in different slots); the client reads a random suffix. In exchange, invalidation has to delete **all N copies**.
- **A local cache for hot keys**: keep hot keys in Caffeine on each instance with a short TTL (1–5 seconds). Redis then gets a few requests per second per pod for that key, no matter how much traffic there is.
- **Read from replicas**: spread reads over the shard's replicas (`ReadFrom.REPLICA_PREFERRED` in Lettuce). The course's sample config picks `ReadFrom.UPSTREAM` (primary only) to avoid reading lagging data, at the cost of not spreading read load.

Detection: `redis-cli --hotkeys` (needs an LFU policy) or client-side per-key metrics; avoid `MONITOR` in production.

:::til[Redis 6 has client-side caching with invalidation messages]{level=senior}
Since Redis 6, a client can enable `CLIENT TRACKING` (over RESP3): Redis remembers which keys a client has read and **sends an invalidation message** when one of them changes. The client keeps a copy in memory and drops it only when told to, so a hot-key local cache no longer has to choose between a long TTL (stale) and a short one (many misses). Lettuce supports it through `ClientSideCaching`. The cost: Redis spends memory on the tracking table, and on disconnect the client must drop its whole local copy.
:::

## 6. Big keys: values that are too large

Most values are 1–2 KB, but `product:34` holds 5 MB (every review embedded in the JSON). Consequences:

- **Timeouts**: reading 5 MB over the network takes tens of milliseconds, and since Redis runs commands on one thread, every other command queues behind it.
- **Bandwidth**: 1,000 reads/s × 5 MB = 5 GB/s, more than the network card can carry.
- **A partial update rewrites the whole value**: adding one review means serializing and sending 5 MB again.
- **Slow reloads** after eviction or expiry.

Fixes: **compress** (gzip, zstd, Snappy) before storing; **split** (hash fields per part, or `product:34:reviews:page:1`); a **longer TTL** so it's reloaded less often; **limit how many** big keys exist (code review, alerts when a value exceeds a threshold such as 100 KB); and **pick the right store**: large files belong in object storage (S3) or a CDN, with the cache holding only a pointer.

Finding big keys: `redis-cli --bigkeys` (by element count) and `--memkeys` (by memory, using `MEMORY USAGE`); both use `SCAN`, so they're safer than `KEYS`.

:::pitfall[`DEL` on a big key blocks Redis; use `UNLINK`]{level=senior}
Deleting a hash or list with millions of elements via `DEL` frees memory **synchronously** on the main thread and can block Redis for hundreds of milliseconds to seconds. `UNLINK` (Redis 4+) removes the key from the keyspace immediately and frees the memory on a background thread. Also enable `lazyfree-lazy-eviction`, `lazyfree-lazy-expire` and `lazyfree-lazy-user-del` so evictions, expiries and `DEL` free memory in the background too (Redis 6.2+ adds `lazyfree-lazy-user-flush` for `FLUSHALL`).
:::

## 7. Out of memory: replacement policies

When Redis reaches `maxmemory`, it follows `maxmemory-policy`:

| Policy | Behaviour |
| --- | --- |
| `noeviction` (default) | rejects writes with an OOM error |
| `allkeys-lru` / `volatile-lru` | evicts the least recently used key (among all keys / only keys with a TTL) |
| `allkeys-lfu` / `volatile-lfu` | evicts the least frequently used key |
| `allkeys-random` / `volatile-random` | evicts at random |
| `volatile-ttl` | evicts the key closest to expiring |

- **LRU** (Least Recently Used): suits recency-driven hot keys, where what was just read is likely to be read again. Redis does **approximated LRU**: it samples `maxmemory-samples` keys (5 by default) and evicts the oldest, with no global linked list.
- **LFU** (Least Frequently Used): suits things that stay popular, like a hot tweet, where one scan over old data shouldn't push them out. Redis uses an 8-bit logarithmic counter that decays over time (`lfu-decay-time`).
- **LRU + LFU**: Caffeine uses **W-TinyLFU**: a small LRU window for new keys, a main area split into probation and protected segments, and a frequency sketch that decides whether a new key is **admitted** at all. It resists scans that would flush hot keys, and its hit rate is usually close to optimal.
- **A preloaded allowlist**: for a flash sale, the known product list is loaded into the cache before the sale opens, with no TTL and no eviction (on a separate instance or in a local cache), instead of hoping LRU guesses right.

:::pitfall[`volatile-*` with keys that have no TTL ends in OOM errors]{level=senior}
The `volatile-*` policies only evict keys **with a TTL**. If most keys are set without one (sessions missing `EX`, "never-expiring" hot keys), Redis finds nothing to evict and behaves like `noeviction`: every write returns `OOM command not allowed`, cache-aside can't populate, and the hit rate collapses. Use `allkeys-lru`/`allkeys-lfu` for a Redis that is purely a cache, and move Redis used as a data store (sessions, locks, queues) to a separate instance with `noeviction`.
:::

## Exercises

The local-cache homework from this lesson (an airport list with Caffeine) lives in [post 3](/en/posts/redis-distributed-lock-review#exercises), together with a review of the reference solution.

### Exercise 1: a flash-sale product page

Task (paraphrased): tonight at 8 pm, 50 products go on sale, with an expected 30,000 req/s to their detail pages, and the database handles at most 2,000 queries/s. Design the caching so the database survives.

Solution:

- **A preloaded allowlist**: at 7:50 pm a job loads the 50 products into Redis with **no TTL**; the displayed price and stock are overwritten by a job every 5 seconds (background refresh), so a breakdown can't happen.
- **Hot keys**: 50 keys × 30,000 req/s pile onto a few nodes; add a Caffeine **local cache** with a 2-second TTL on each pod. 40 pods × 50 keys × 0.5 reads/s = 1,000 Redis reads per second instead of 30,000.
- **Stampede**: Caffeine's `cache.get(key, loader)` so each pod loads each key only once.
- **Penetration**: validate that the id belongs to the allowlist; any other id gets a 404 without touching the database.
- **Avalanche**: other pages use jittered TTLs; a bulkhead caps concurrent cache-miss queries to the database, for example at 50.
- Stock decrements never rely on the cache: `UPDATE ... WHERE stock > 0` or an atomic `DECR`, see [transactions and locking](/en/posts/transaction-isolation-locking).

### Exercise 2: size a Bloom filter

Task (paraphrased): there are 50 million user ids, and you want to block non-existent ids with a 0.1% false-positive rate. How much memory and how many hash functions does the Bloom filter need?

Solution: `m = −n·ln p / (ln 2)² = 50·10⁶ × 6.908 / 0.4805 ≈ 719 million bits ≈ 90 MB`; `k = (m/n)·ln 2 ≈ 14.4 × 0.693 ≈ 10`. Every new user needs a `BF.ADD`; deleted users remain "possibly present" until the next periodic rebuild. Compared with null caching: a fixed 90 MB that blocks even 10 million distinct random ids.

## Interview questions

### Mid

:::interview[How do cache avalanche, breakdown and penetration differ?]{level=mid}
Avalanche: the cache goes down or a **huge number** of keys expire together, and load spills onto the database broadly. Breakdown: **one** hot key expires, and thousands of requests miss and reload it at once. Penetration: requests ask for keys that exist **neither** in the cache nor in the database, so they always go through to the database. Fix them with HA + jitter + database protection; background refresh/mutex/single-flight; and null caching + validation + Bloom filters, respectively.
:::

:::interview[What is a Bloom filter and where does it fit in caching?]{level=mid}
A bit array plus k hash functions. Adding an element sets k bits; checking it says "definitely absent" if any bit is unset and "possibly present" if all are set. No false negatives, false positives at a chosen rate, and no deletion. It sits in front of the cache to stop penetration: ids that definitely don't exist get an immediate 404. A million ids at a 1% false-positive rate take only about 1.2 MB.
:::

### Senior

:::interview[A hot key expires and overloads the database. Which fix do you pick?]{level=senior}
It depends on the key set and the number of instances. Single-flight in the JVM (Caffeine `get(key, loader)`) should always be on, but it only collapses loads within one pod. For the few truly hot keys: no TTL plus background refresh, or stale-while-revalidate (`refreshAfterWrite`) so requests never wait. To limit loads across the whole cluster: a per-key mutex in Redis (`SET NX PX` with a token), with other requests serving the old value or waiting briefly. XFetch if you want no locks at all. Add a bulkhead to cap concurrent reloads hitting the database.
:::

:::interview[What are the downsides of caching nulls to stop penetration?]{level=senior}
Every junk id takes a key, so an attacker using random ids can fill memory, and the first request for each id still reaches the database. The TTL must be short, or a record created later is reported missing until it expires. In Spring, `disableCachingNullValues()` plus `unless = "#result == null"` turns this protection off entirely. Combine it with validation and a Bloom filter.
:::

:::interview[A hot key on Redis Cluster: why doesn't adding nodes help, and what do you do?]{level=senior}
A key belongs to one slot and a slot lives on one node, so all of that key's traffic still goes to one node however big the cluster is. Fixes: a short-TTL local cache on each instance (or Redis 6 client-side caching with invalidation), replicating the key into N suffixed copies spread across slots (and deleting all N on invalidation), or reading from replicas if lagging data is acceptable. Detect it with `--hotkeys` under an LFU policy or with client-side metrics.
:::

:::interview[What problems do big keys cause and how do you deal with them?]{level=senior}
A multi-MB value makes commands slow and blocks everything else on the single command thread, eats bandwidth, forces whole-value rewrites for partial updates, and reloads slowly. Deal with it by compressing, splitting into several keys or hash fields, using a longer TTL, enforcing size limits in review and alerts, and moving large files to object storage. Find them with `--bigkeys`/`--memkeys`; delete them with `UNLINK` instead of `DEL`.
:::

:::interview[How do LRU, LFU and W-TinyLFU differ, and which policy would you pick in Redis?]{level=senior}
LRU evicts the key read longest ago; it suits recency, but one scan can flush hot keys. LFU evicts the least frequently read key; it suits long-term popularity and needs counter decay so once-hot keys don't stay forever. W-TinyLFU (Caffeine) combines them: a small LRU window for new keys and a frequency sketch that decides whether a newcomer gets into the main area. Redis uses sampled, approximated LRU/LFU; for a pure cache pick `allkeys-lru` or `allkeys-lfu`; the default `noeviction` only makes sense when Redis is a data store.
:::

:::interview[Your Redis cache cluster dies at peak traffic. How should the system behave?]{level=senior}
Errors must come back fast (short client timeouts, an open circuit breaker), not hang threads. The cache-miss path to the database goes through a bulkhead or rate limit, and anything above it fails fast or returns degraded data (empty lists, defaults) for non-essential features. An L1 local cache carries the hottest data. When Redis recovers: reload from persistence or warm up hot keys first, then ramp traffic back. Long term: Sentinel or Cluster with replicas, and a load test of the "Redis is down" scenario to know how much the database can actually take.
:::

## Useful phrases for interviews

- "A 99 percent hit rate means the database is only sized for one percent of the traffic, so losing the cache is an outage, not a slowdown."
- "We add jitter to every TTL so keys loaded together don't expire together."
- "Single-flight collapses concurrent misses into one load per key, but only within a single instance."
- "For the handful of really hot keys, we don't expire them at all; a background job refreshes them."
- "A Bloom filter in front of the cache answers 'definitely not here', which stops random-id attacks for about ten bits per id."
- "Adding nodes doesn't fix a hot key, because one key always lives on one node; we put a short-lived local cache in front of it."
- "We delete big keys with UNLINK, so the memory is freed on a background thread."
- "For a Redis that's purely a cache, I'd use allkeys-lfu; volatile policies can end in OOM errors if keys have no TTL."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
