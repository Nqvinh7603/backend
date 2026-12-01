---
title: "How do Redis and Memcached differ, and when do you choose each for a project?"
level: mid
access: free
order: 230
subtopic: redis-core
tags: [redis, memcached, valkey, cache]
posts: [redis-ben-trong-vi-sao-nhanh, redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, why-redis-single-threaded-fast, redis-persistence-rdb-aof, multi-level-cache-local-redis]
quiz:
  question: "A project needs a rate limiter, locks, a leaderboard, plus replicas and failover. Someone proposes Memcached because it is multi-threaded. What is the right call?"
  options:
    - "Good fit, since Memcached has faster sorted sets than Redis"
    - "Good fit, since Memcached has persistence and replication"
    - "Poor fit, since Memcached is plain string key–value with no replicas"
    - "Poor fit, since Memcached is slower than Redis under every load"
  answer: 2
  why: "Memcached is a plain string key–value cache with no persistence, no replication and no sorted set for a leaderboard. Multi-threading is a real advantage, but only matters for a pure cache."
---

## Short answer

**Memcached** is a **pure key–value cache**: byte strings, **multi-threaded**, no persistence, no replication. **Redis** is an **in-memory data store** with **many data types**, atomic operations, persistence, replication and Cluster; new projects almost always pick **Redis or Valkey**.

```mermaid
flowchart TD
  Q{"Need structures, atomic ops,<br/>persistence?"} -->|"yes"| R["Redis or Valkey"]
  Q -->|"no"| F{"Need replicas, failover?"}
  F -->|"yes"| R
  F -->|"no, want multi-threading"| M["Memcached"]
```

**3 points to say:**

1. **Memcached**: string key–value, **multi-threaded** so one node uses many cores, and losing the cache is acceptable.
2. **Redis/Valkey**: leaderboards, `INCR`, rate limiters, locks, **atomic server-side operations**, **replicas and failover**.
3. Licensing: Redis 7.4 moved to RSALv2/SSPLv1; **Valkey** is the BSD fork; **Redis 8** added an **AGPLv3** option.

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

## Follow-up questions

- **Is single-threaded Redis slower than Memcached?** One Redis node usually reaches hundreds of thousands of ops/second; beyond that, shard with Cluster. Memcached uses many cores on one node better.
- **Does moving from Redis to Valkey need code changes?** Usually not: Valkey keeps protocol and command compatibility with Redis 7.2; Lettuce, Jedis and Spring Data Redis work.
- **Trap:** "Redis has persistence, so use it as the main database instead of PostgreSQL." AOF `everysec` can still lose about a second of data, replication is asynchronous, and there are no relational queries.

::::deep[How Memcached allocates memory, and why it matters]
Memcached splits RAM into **slab classes**, each holding chunks of one size (say 96 B, 120 B, 152 B…); an item goes into the smallest chunk that fits. No fragmentation, fast allocation, but the leftover space in each chunk is **wasted**, and slabs can **"calcify"**: when the item size distribution shifts, one class fills up and evicts keys while another sits empty. Newer versions have a slab rebalancer that moves pages between classes.

Redis allocates per value with **jemalloc** and has `activedefrag` against fragmentation. In exchange, every Redis key carries a few dozen bytes of metadata, so when storing hundreds of millions of small keys, group them into small hashes to save memory.
::::
