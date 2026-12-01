---
title: "What are Redis's main data types, and what problem does each one solve?"
level: junior
access: free
order: 210
subtopic: redis-core
tags: [redis, data-structures]
posts: [redis-cau-truc-du-lieu-thuc-te, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, redis-queue-streams-vs-kafka, redis-counters-at-scale]
quiz:
  question: "You need a leaderboard of 10 million players, scores change constantly, and you must get one player's rank. Which data type fits best?"
  options:
    - "List, re-sorted after each score update"
    - "Sorted set, with `ZADD` and `ZREVRANK`"
    - "Hash, each field holding one player's score"
    - "Set, since each player appears only once"
  answer: 1
  why: "A sorted set is a skiplist + hashtable, so score updates and rank lookups are both O(log N) on the server. Hashes and Sets have no order, and a List must re-sort the whole list."
---

## Short answer

**Redis** is an **in-memory** key-value store with **built-in data structures**: caching, sessions, counters, rate limiting, locks, leaderboards, light queues. Pick the right type and each operation is **one O(1) or O(log N) command on the server**.

```mermaid
flowchart TD
  Q{"What is the problem?"} -->|"cache, counter, lock"| S["String"]
  Q -->|"edit single fields"| H["Hash"]
  Q -->|"unique members"| ST["Set"]
  Q -->|"ranking, delay queue"| Z["Sorted set"]
  Q -->|"log with consumer groups"| X["Stream"]
```

**3 points to say:**

1. Pick the type so the operation is **one atomic server-side command**, instead of reading the whole object into the app and writing it back.
2. **Hash** for editing single fields, **JSON string** for reading and writing as a whole; small hashes are stored as a very compact **`listpack`**.
3. **Sorted set** = **skiplist + hashtable**: `ZADD`/`ZRANK` in O(log N), a fit for leaderboards and delay queues.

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

## Follow-up questions

- **A concrete example?** A cart as a hash with a 30-day TTL.
- **When not to use Redis?** Ad-hoc queries, joins, durable ACID transactions, or data far larger than RAM.
- **How do you check encoding and size?** `OBJECT ENCODING key`, `MEMORY USAGE key`.
- **Trap:** "Redis is just a string cache." Its biggest value is atomic server-side data structures.
