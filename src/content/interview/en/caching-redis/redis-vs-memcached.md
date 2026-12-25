---
title: "How do Redis and Memcached differ, and when do you choose each for a project?"
level: mid
access: pro
order: 230
subtopic: redis-core
tier: extended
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
  wrong:
    - "Memcached has no sorted sets. It only stores strings by key."
    - "Memcached has no persistence and no built-in replication. A restart loses all data."
    - "Memcached is multi-threaded and is not slow for plain string caching. It is ruled out by missing features, not speed."
---

## Short answer

**Memcached** is a **plain string** key-value cache, **multi-threaded**, with no disk persistence and no replicas. **Redis** has **many data types**, atomic commands, persistence and replicas; new projects almost always pick **Redis or Valkey**.

```mermaid
flowchart TD
  Q{"Need structures, atomic ops,<br/>persistence?"} -->|"yes"| R["Redis or Valkey"]
  Q -->|"no"| F{"Need replicas, failover?"}
  F -->|"yes"| R
  F -->|"no, want multi-threading"| M["Memcached"]
```

**3 points to say:**

1. Memcached: string cache only, losing it is fine.
2. Redis: leaderboards, locks, replicas, failover.
3. Valkey is the open-source fork of Redis.

## 1. Quick comparison?

Memcached is like a coat-check locker: drop off and pick up fast, nothing more. Redis is a warehouse with shelves, drawers, a ledger and a backup site.

| | Memcached | Redis / Valkey |
|---|---|---|
| Data types | byte strings | string, hash, set, sorted set, stream… |
| Threads | multi-threaded | commands run on one thread |
| Disk | no | RDB, AOF |
| Replicas, failover | not built in | replicas, Sentinel, Cluster |

## 2. When to pick which?

- **Memcached**: you only cache serialized objects, want one node to use many cores, and losing the cache on restart is fine.
- **Redis/Valkey**: you need sorted sets, `INCR`, rate limiters, locks, sessions, or a cache that survives a node dying.

## 3. What about licensing today?

- Redis 7.4 (2024) dropped the BSD license; the community forked **Valkey** (BSD, Linux Foundation), and AWS and Google Cloud both offer Valkey services.
- **Redis 8** (2025) added an AGPLv3 option.

## Follow-up questions

- **Is single-threaded Redis slower than Memcached?** Each Redis node still does hundreds of thousands of commands per second; shard with Cluster for more.
- **Does moving from Redis to Valkey need code changes?** Usually not: same protocol, and Lettuce, Jedis and Spring Data Redis work.
- **Trap:** "Redis has persistence, so it can replace PostgreSQL." AOF can still lose about 1 second, and there are no relational queries.
