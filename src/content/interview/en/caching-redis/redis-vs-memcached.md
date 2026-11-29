---
title: "How do Redis and Memcached differ, and when do you choose each for a project?"
level: mid
access: free
order: 330
subtopic: redis-core
tags: [redis, memcached, valkey, cache]
posts: [redis-ben-trong-vi-sao-nhanh, redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, why-redis-single-threaded-fast, redis-persistence-rdb-aof, multi-level-cache-local-redis]
---

## Short answer

**Memcached** is a **pure key–value cache**: values are byte strings, it is **multi-threaded**, has no persistence and no replication, and the cluster is formed by **clients splitting keys themselves**. **Redis** is an **in-memory data store** with **many data types** (hash, list, set, sorted set, stream), atomic operations, Lua, **persistence**, **replication** and **Cluster**. New projects almost always pick **Redis or Valkey** (the open-source fork of Redis); Memcached wins only when you need a **simple, very large string cache** that uses many CPU cores per node.

## 1. A quick comparison?

| Criterion | Memcached | Redis / Valkey |
|---|---|---|
| Data types | Byte strings | String, hash, list, set, sorted set, stream, bitmap, HyperLogLog… |
| Threading | Multi-threaded | Commands run single-threaded, multi-threaded I/O (6+) |
| On-disk persistence | No | RDB, AOF |
| Replication, failover | Not built in | Replicas, Sentinel, Cluster |
| Value size limit | 1 MB per item by default | Up to 512 MB per string |
| Extras | CAS (`gets`/`cas`) | Lua/Functions, pub/sub, TTL, transactions, locks |

## 2. When do you pick Memcached?

- You only need to **cache rendered output or serialized objects**, with no structure.
- You want **one node to use many cores** without running several shards.
- Losing the cache is fully acceptable (restart = empty cache).

## 3. When do you pick Redis/Valkey?

- You need **data structures**: leaderboards (sorted sets), counters (`INCR`), rate limiters, light queues, sessions.
- You need **server-side atomic operations** instead of read–modify–write in the app.
- You need **replicas and failover** so the cache doesn't vanish when a node dies.
- One system for several jobs: cache, distributed locks, pub/sub.

## 4. What is the licensing situation today?

- Redis 7.4 (2024) moved to **RSALv2/SSPLv1**, no longer BSD.
- The community forked **Valkey** (Linux Foundation, BSD-3) from Redis 7.2.4; Valkey 9.0 shipped in October 2025; AWS and Google Cloud both offer managed Valkey.
- **Redis 8** (2025) added an **AGPLv3** option and folded JSON, search and time series into the open-source distribution.

## Summary

- Memcached: string key–value, multi-threaded, no persistence, no replication.
- Redis/Valkey: many data types, atomic operations, persistence, Cluster.
- Default to Redis or Valkey; Memcached for a simple, very large string cache.
- Check the licence: Valkey is BSD, Redis 8 offers AGPLv3.

## Follow-up questions

- **Is single-threaded Redis slower than Memcached?** One Redis node usually reaches hundreds of thousands of ops/second; beyond that, shard with Cluster. Memcached uses many cores on one node better.
- **Does moving from Redis to Valkey need code changes?** Usually not: Valkey keeps protocol and command compatibility with Redis 7.2; Lettuce, Jedis and Spring Data Redis work.
- **Trap:** "Redis has persistence, so use it as the main database instead of PostgreSQL." AOF `everysec` can still lose about a second of data, replication is asynchronous, and there are no relational queries.

::::deep[How Memcached allocates memory, and why it matters]
Memcached splits RAM into **slab classes**, each holding chunks of one size (say 96 B, 120 B, 152 B…); an item goes into the smallest chunk that fits. No fragmentation, fast allocation, but the leftover space in each chunk is **wasted**, and slabs can **"calcify"**: when the item size distribution shifts, one class fills up and evicts keys while another sits empty. Newer versions have a slab rebalancer that moves pages between classes.

Redis allocates per value with **jemalloc** and has `activedefrag` against fragmentation. In exchange, every Redis key carries a few dozen bytes of metadata, so when storing hundreds of millions of small keys, group them into small hashes to save memory.
::::
