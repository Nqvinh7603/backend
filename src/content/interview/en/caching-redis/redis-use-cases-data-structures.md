---
title: "What are Redis's main data types, and what problem does each one solve?"
level: junior
access: pro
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
  wrong:
    - "Re-sorting 10 million elements on every score change is far too costly, and a List has no rank-by-player command."
    - "A Hash reads one player's score fast but has no order. Getting a rank means pulling everything and sorting."
    - "True, a Set keeps members unique, but it stores no score and has no order to rank by."
---

## Short answer

**Redis** is an **in-RAM** key-value store with **many built-in data types**. Pick the right type and each job becomes **one command on the server**: fast and never interleaved.

```mermaid
flowchart TD
  Q{"What is the job?"} -->|"cache, counter, lock"| S["String"]
  Q -->|"edit single fields"| H["Hash"]
  Q -->|"unique members"| ST["Set"]
  Q -->|"ranking, delayed queue"| Z["Sorted set"]
  Q -->|"log with consumer groups"| X["Stream"]
```

**3 points to say:**

1. One command on the server, no app round trip.
2. A hash when you edit single fields.
3. A sorted set for ranking, O(log N).

## 1. Which type for which job?

Like a toolbox: screwdriver for screws, hammer for nails. Pick the wrong type and you must pull the whole value into the app to work on it.

| Type | Typical use | Key commands |
|---|---|---|
| String | JSON cache, counter, lock | `SET k v EX 60 NX`, `INCR` |
| Hash | Multi-field object, shopping cart | `HSET`, `HINCRBY` |
| List | Recent feed, simple queue | `LPUSH`, `LTRIM` |
| Set | Tags, who liked a post | `SADD`, `SISMEMBER` |
| Sorted set | Leaderboard, delayed queue | `ZADD`, `ZREVRANK` |
| Stream | Event log with consumer groups | `XADD`, `XREADGROUP` |

## 2. Hash or JSON string for a user?

- **Hash**: you edit **single fields** (`HINCRBY` reward points) without overwriting the whole object.
- **JSON string**: you always read and write it **whole**, nested objects.

Small hashes (≤ 512 fields by default) are stored in compact `listpack` form, which saves a lot of RAM.

## 3. Why is a sorted set fast?

Inside it is a **skiplist + hashtable**: `ZADD` and `ZREVRANK` are both O(log N), and fetching the top 10 is O(log N) too. A leaderboard of tens of millions of players still runs fine on one sorted set.

## Follow-up questions

- **When not to use Redis?** You need ad-hoc queries, joins, durable transactions, or data much larger than RAM.
- **How much RAM does a key use?** `MEMORY USAGE key`, `OBJECT ENCODING key`.
- **Trap:** "Redis is just a string cache." Its biggest value is data structures updated atomically on the server.
