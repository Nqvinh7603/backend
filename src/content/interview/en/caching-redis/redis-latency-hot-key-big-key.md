---
title: "Hot keys, big keys and slow commands are pushing Redis p99 up: how do you find and fix them?"
level: senior
access: max
order: 520
subtopic: redis-ops
tags: [redis, latency, hot-key, big-key]
posts: [su-co-cache-avalanche-breakdown-penetration, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, multi-level-cache-local-redis, redis-counters-at-scale]
quiz:
  question: "A 6-master Redis Cluster has rising p99 because one key is read 200K times/second and only one node is overloaded. Does adding masters fix it?"
  options:
    - "Yes, because load is spread evenly onto the new node"
    - "Yes, because Cluster splits a hot key across several slots"
    - "No, because one key always lives in one slot on one node"
    - "Yes, once resharding moves the hot key to a new node"
  answer: 2
  why: "The slot comes from the key name, so every read of that key goes to one node; resharding just moves the problem. Fix it with a few seconds of L1 local cache, key replication, or replica reads."
  wrong:
    - "A new node only redistributes slots. Every read of the hot key still goes to the node holding its slot."
    - "The slot is computed from the key name, so one key has one slot. Cluster never splits a key."
    - "Resharding only moves the hot key, with its 200K reads per second, to another node. That node overloads instead."
---

## Short answer

Redis runs commands **on one thread**, so a slow command or a **huge key** slows **every client**. A **very hot key** puts all its load on **one node**, so adding nodes does not help.

```mermaid
flowchart TD
  T["p99 up, client timeouts"] --> S["SLOWLOG, LATENCY DOCTOR"]
  S -->|"slow command, big key"| K["SCAN, UNLINK, split it"]
  T -->|"one node overloaded"| H["Hot key: local cache, replicate"]
```

**3 points to say:**

1. Replace `KEYS` with `SCAN`.
2. Split big keys and delete them with `UNLINK`.
3. Cache hot keys locally for a few seconds.

## 1. What is a slow command and where do you find it?

Like a counter with one clerk: one customer with a long errand makes the whole queue wait.

- `KEYS *` walks the whole keyspace; tens of millions of keys block for seconds. Use `SCAN 0 MATCH user:* COUNT 1000`.
- Block dangerous commands (`KEYS`, `FLUSHALL`) with ACLs.
- Find the culprit: `SLOWLOG GET`, `LATENCY DOCTOR`.

## 2. How do you handle a big key?

Examples: a hash with 5 million fields, a string over 10 MB.

| Causes | Fix |
|---|---|
| slow reads, heavy bandwidth | split by day: `user:{id}:events:{yyyymmdd}` |
| deleting blocks the thread | `UNLINK` (deletes in the background) |
| reading everything at once | read in parts with `HSCAN` |

Find them with `redis-cli --bigkeys`.

## 3. How do you handle a hot key?

A key read 200 thousand times per second lives on **one node**.

- A local cache in the app for a few seconds: the most effective.
- Replicate it as `key#0..key#N` and read a random copy.
- Read from replicas.

## Follow-up questions

- **How do you prevent big keys?** Size rules (≤ 10 KB, ≤ 5,000 elements) checked in review.
- **Infrastructure causes?** Swap, Transparent Huge Pages, a slow disk when writing the AOF.
- **Trap:** "Redis Cluster solves hot keys." The cluster spreads many keys across nodes; it does not split one key.
