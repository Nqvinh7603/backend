---
title: "What are Redis's main data types, and what problem does each one solve?"
level: junior
access: free
order: 210
subtopic: redis-core
tags: [redis, data-structures]
posts: [redis-cau-truc-du-lieu-thuc-te, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, redis-queue-streams-vs-kafka, redis-counters-at-scale]
---

## Short answer

**Redis** is an **in-memory** key-value store with **built-in data structures**, commonly used for caches, sessions, counters, rate limits, locks, leaderboards and light queues. With the right type, an operation is **one O(1) or O(log N) command on the server**, instead of fetching a whole object into the app and writing it back.

## 1. Which type for what?

| Type | Example use | Typical commands |
|---|---|---|
| String | JSON cache, counters, locks | `SET k v EX 60 NX`, `INCR` |
| Hash | Multi-field objects, carts (`cart:{user}` → sku: qty) | `HSET`, `HINCRBY`, `HGETALL` |
| List | Recent feeds, simple queues | `LPUSH`, `LTRIM`, `BLMOVE` |
| Set | Tags, who liked, unique members | `SADD`, `SISMEMBER`, `SINTER` |
| Sorted set | Leaderboards, delayed queues, sliding windows | `ZADD`, `ZREVRANGE`, `ZRANK` |
| Stream | Event logs with consumer groups | `XADD`, `XREADGROUP`, `XACK` |
| HyperLogLog / Bitmap | Approximate unique counts, daily check-ins | `PFADD`, `SETBIT` |

## 2. Hash or a JSON string for a user?

- **Hash**: when you read/update **individual fields** (`HINCRBY` reward points) without overwriting the object.
- **JSON string**: when you always read/write **the whole thing** and the object is nested.

Small hashes (by default ≤ 128 fields, values ≤ 64 bytes) use the very compact **`listpack`** encoding; past that they become hashtables using much more RAM. **Splitting hashes** can save a lot of memory.

## 3. Why are sorted sets fast?

- **Skiplist + hashtable**: `ZADD`/`ZRANK` O(log N), top-K O(log N + K).
- A skiplist was chosen over a balanced tree because it's **simple to implement and range scans come naturally**, with similar performance.
- A leaderboard of **50 million players** still works on one ZSET (a few GB of RAM), or split by season/region.

## Summary

- Redis = in-memory key-value + atomic data structures.
- Pick the type so each operation is one server-side command.
- Hashes for per-field updates; JSON for whole-object reads.
- Small hashes use listpack, very compact.
- ZSET: a skiplist, good for leaderboards and delayed queues.

## Follow-up questions

- **A concrete example?** A cart as a hash with a 30-day TTL.
- **When not to use Redis?** Ad-hoc queries, joins, durable ACID transactions, or data far larger than RAM.
- **How do you check encoding and size?** `OBJECT ENCODING key`, `MEMORY USAGE key`.
- **Trap:** "Redis is just a string cache." Its biggest value is atomic server-side data structures.
