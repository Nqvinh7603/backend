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

Redis is an in-RAM key-value store with many data types built in. Pick the right one and each job is a single command on the server, fast and never interleaved with other commands.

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

## 1. Add 10 points twice, get 10 points

A user has 50 points, stored inside a JSON string. Two requests each add 10: both read 50, both compute 60, both write it back. It should have been 70.

Store the user as a hash and each request just calls `HINCRBY user:42 points 10`. Redis runs the commands one after another, so the result is 70 and the other fields are left alone. A JSON string still fits when the object is nested and always read and written whole.

Small hashes also take less RAM: by default, up to 512 fields with short values are kept in the compact `listpack` form.

## 2. Look up the type by the job

| Type | Typical use | Key commands |
|---|---|---|
| String | JSON cache, counter, lock | `SET k v EX 60 NX`, `INCR` |
| Hash | Multi-field object, shopping cart | `HSET`, `HINCRBY` |
| List | Recent feed, simple queue | `LPUSH`, `LTRIM` |
| Set | Tags, who liked a post | `SADD`, `SISMEMBER` |
| Sorted set | Leaderboard, delayed queue | `ZADD`, `ZREVRANK` |
| Stream | Event log with consumer groups | `XADD`, `XREADGROUP` |

## 3. One player's rank among 10 million

With scores in a hash, reading one player's score is quick, but finding their rank means pulling all 10 million and sorting. A sorted set keeps the order ready in a skiplist, with a hashtable beside it to look up a score by name. `ZADD` to change a score and `ZREVRANK` to get a rank are both O(log N): around 24 steps for 10 million members.

## Follow-up questions

- **When not to use Redis?** You need ad-hoc queries, joins, durable transactions, or data much larger than RAM.
- **How much RAM does a key use?** `MEMORY USAGE key`, `OBJECT ENCODING key`.
- **Trap:** Describing Redis only as a place to keep JSON. Read, edit and write back that way, and two requests at once lose an update.
