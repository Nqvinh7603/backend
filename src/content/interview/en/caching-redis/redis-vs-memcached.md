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

Memcached is a multi-threaded string cache with no persistence and no replicas. Redis has many data types, persistence and replicas. New projects usually pick Redis or Valkey.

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

## 1. A leaderboard needs a sorted set, Memcached only has strings

A player has just earned 10 points. In Redis one `ZINCRBY` updates the score and keeps the ranking in order, and `ZRANGE ... REV` returns the top 10.

Memcached sees the value as a string of bytes. The application has to read the whole board, change it and write it back, and two requests doing that at once can lose an update unless they use CAS.
## 2. After a restart Memcached is empty, Redis can reload

A restarted Memcached node starts with an empty cache, and there is no built-in replication. Redis can write to disk with RDB or AOF and keep replicas, while Sentinel or Cluster promotes a replica when the primary dies.

In return, Memcached handles commands on many threads, so one node can use many cores. Redis runs commands on a single thread.

## 3. Default to Redis or Valkey

Projects tend to start with a cache and later need sessions, locks or a rate limiter. Memcached fits when you only cache serialized objects, want to use many cores and can afford to lose the cache.

On licensing, Redis 7.4 (2024) dropped BSD, so the community forked Valkey, which stays BSD under the Linux Foundation. AWS and Google Cloud both offer Valkey services. Redis 8 (2025) added an AGPLv3 option.

## Follow-up questions

- **Is single-threaded Redis slower than Memcached?** Each Redis node still does hundreds of thousands of commands per second; shard with Cluster for more.
- **Does moving from Redis to Valkey need code changes?** Usually not: same protocol, and Lettuce, Jedis and Spring Data Redis work.
- **Trap:** If you drop PostgreSQL because Redis has persistence, a crash can still cost about 1 second of AOF data, and you no longer have relational queries.
