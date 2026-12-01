---
title: "Hot keys, big keys and slow commands are pushing Redis p99 up: how do you find and fix them?"
level: senior
access: pro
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
---

## Short answer

Redis runs commands **on one thread**, so **anything that holds the thread** (O(N) commands, big keys, fork, swap) raises p99 for **every client**. A **hot key** piles load onto **one node**, so adding nodes doesn't help.

```mermaid
flowchart TD
  T["p99 up, client timeouts"] --> S["SLOWLOG, LATENCY DOCTOR"]
  S -->|"O(N) command, big key"| K["SCAN, UNLINK, split buckets"]
  T -->|"one node overloaded"| H["Hot key: L1, replicate key"]
  S --> I["INFO: memory, fork, CPU"]
  I --> N["Network, swap, THP"]
```

**3 points to say:**

1. **Replace `KEYS` with `SCAN`**, block dangerous commands with ACL or `rename-command`; find the culprit with `SLOWLOG GET`.
2. **Big keys**: split into buckets, delete with **`UNLINK`**, read in parts with `HSCAN`.
3. A **hot key** lives on one slot, one node, one core: an **L1 local cache** for a few seconds, **replicate the key**, read from replicas.

## 1. What are slow commands and where do you find them?

- **`KEYS *`** walks the whole keyspace: tens of millions of keys block for seconds. Use `SCAN 0 MATCH user:* COUNT 1000` instead (cursor-based, may return duplicates, so dedup on the client).
- **Block dangerous commands** with `rename-command` or ACLs: `KEYS`, `FLUSHALL`.
- **Find the culprit**: `SLOWLOG GET`, `LATENCY DOCTOR`, `INFO commandstats`.

## 2. What do big keys cause, and how do you fix them?

Examples: a hash with 5 million fields, a list of hundreds of MB, a string over 10 MB.

| Causes | Fix |
|---|---|
| Slow full reads, bandwidth spikes | Split into buckets: `user:{id}:events:{yyyymmdd}` |
| Deletes block the thread | `UNLINK`, enable `lazyfree-lazy-eviction`, `lazyfree-lazy-expire` |
| Stuck slot migration, replication lag | Read in parts with `HSCAN` |

Find them with `redis-cli --bigkeys` / `--memkeys` or by analysing an RDB file.

## 3. How do you handle a hot key?

A key taking 200K QPS lives on **one slot, one node, one core**.

- **An L1 local cache** for a few seconds in the app: the most effective.
- **Replicate** it as `key#0..key#N` across slots and read a random one.
- **Read from replicas**.

Find hot keys with `redis-cli --hotkeys` (needs an LFU policy) or client-side stats.

## 4. Infrastructure causes?

- **Swap**: set `maxmemory` below RAM, disable swap.
- **Transparent Huge Pages** make fork slow.
- **AOF fsync** on slow disks; **noisy neighbours** on VMs.

## Follow-up questions

- **Redis used as a rate limiter is raising API p99?** Short timeouts + fail-open, or count locally and sync periodically.
- **How do you prevent big keys up front?** A size convention (e.g. ≤ 10 KB, ≤ 5,000 elements) checked in review.
- **Trap:** "Redis Cluster solves hot keys." Cluster spreads keys, not a single key.
