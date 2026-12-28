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

Redis runs commands on one thread, so one slow command or one huge key makes every client wait. A very hot key sends all its load to a single node, and adding nodes does nothing for it.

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

## 1. `KEYS` blocks Redis: use `SCAN` instead

`KEYS user:*` walks the whole keyspace. With tens of millions of keys Redis is busy for seconds, and every `GET` behind it waits.

`SLOWLOG GET` shows which commands ran long and `LATENCY DOCTOR` suggests causes. Use `SCAN 0 MATCH user:* COUNT 1000` instead: it covers a little per call and lets other clients in between. Deny `KEYS` and `FLUSHALL` with ACLs.

## 2. Big keys: read with `HSCAN`, delete with `UNLINK`

`redis-cli --bigkeys` points out hashes with 5 million fields or strings over 10 MB. Reading the whole thing at once clogs both the thread and the network, so read it in parts with `HSCAN`. Deleting it with `DEL` blocks the thread too; `UNLINK` detaches the key at once and frees the memory in the background.

In the long run, split it, for example a user's events by day: `user:{id}:events:{yyyymmdd}`.

## 3. Hot keys: local cache and key copies

Cluster computes the slot from the key name, so 200 thousand reads a second of one key all go to one node. Resharding just moves the load elsewhere.

Start by caching the value in the app for a few seconds. With 20 instances each asking Redis once a second, that node is down to about 20 reads per second. The cost is data that may be a few seconds old. If that isn't enough, copy the key to `key#0..key#N` and read a random copy, or read from replicas.

## Follow-up questions

- **How do you prevent big keys?** Size rules (≤ 10 KB, ≤ 5,000 elements) checked in review.
- **Infrastructure causes?** Swap, Transparent Huge Pages, a slow disk when writing the AOF.
- **Trap:** Adding nodes to the Cluster to rescue one hot key. Cluster never splits a single key, so you pay for machines and p99 stays put.
