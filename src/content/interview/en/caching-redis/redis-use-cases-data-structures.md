---
title: "What are Redis's main data types, and what problem does each one solve?"
level: junior
access: free
order: 20
tags: [redis, data-structures]
posts: [redis-cau-truc-du-lieu-thuc-te, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, redis-queue-streams-vs-kafka, redis-counters-at-scale]
---

## Short answer

Redis is an in-memory key-value store with built-in data structures, commonly used for caching, sessions, counters, rate limiting, locks, leaderboards and lightweight queues. Picking the right type lets an operation be a single O(1) or O(log N) server-side command instead of reading the whole object into the app and writing it back.

## Deep dive

| Type | Typical use | Key commands |
|---|---|---|
| String | JSON cache, counter, lock | `SET k v EX 60 NX`, `INCR` |
| Hash | Multi-field object, shopping cart (`cart:{user}` → sku: qty) | `HSET`, `HINCRBY`, `HGETALL` |
| List | Recent feed, simple queue | `LPUSH`, `LTRIM`, `BLMOVE` |
| Set | Tags, users who liked, unique members | `SADD`, `SISMEMBER`, `SINTER` |
| Sorted set | Leaderboard, delayed queue, sliding window | `ZADD`, `ZREVRANGE`, `ZRANK` |
| Stream | Event log with consumer groups | `XADD`, `XREADGROUP`, `XACK` |
| HyperLogLog / Bitmap | Approximate unique counts, daily check-ins | `PFADD`, `SETBIT` |

Hash or JSON string for a user? Use a hash when you read or modify single fields (`HINCRBY` loyalty points) without rewriting the whole object; use a JSON string when you always read/write the whole thing and it is nested. Small hashes (by default ≤ 128 fields, values ≤ 64 bytes) are stored as a compact `listpack`; past the threshold they convert to a hashtable that uses much more RAM, so splitting hashes can save a lot of memory.

A sorted set is a skiplist plus a hashtable: `ZADD`/`ZRANK` are O(log N), top-K is O(log N + K). A skiplist was chosen over a balanced tree because it is simpler to implement, range scans are natural, and performance is comparable. A leaderboard of 50 million players still works on one ZSET (a few GB of RAM), or you shard by season/region.

## Tips & follow-ups

- Give a use case with concrete commands, e.g. a cart as a hash with a 30-day TTL.
- Follow-up: when not to use Redis? When you need ad-hoc queries, joins, durable ACID transactions, or data much larger than RAM.
- Senior point: check encoding with `OBJECT ENCODING key` and size with `MEMORY USAGE key`.
- **Common misconception:** Redis is just a string cache. Most of its value lies in atomic server-side data structures.
