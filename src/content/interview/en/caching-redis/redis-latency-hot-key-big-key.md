---
title: "Hot keys, big keys and slow commands are pushing Redis p99 up: how do you find and fix them?"
level: senior
access: pro
order: 520
subtopic: redis-ops
tags: [redis, latency, hot-key, big-key]
posts: [su-co-cache-avalanche-breakdown-penetration, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, multi-level-cache-local-redis, redis-counters-at-scale]
---

## Short answer

Redis executes commands **on one thread**, so **anything that holds the thread** raises p99 for **every client**: O(N) commands like `KEYS *`, `HGETALL` on a big key, `DEL` of a key with millions of elements, fork during BGSAVE, swapping. A **hot key** piles load onto **one node**, so adding nodes doesn't help. The fixes: ban O(N) commands, split big keys, delete with `UNLINK`, and absorb hot keys with a local cache or key replication.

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

## Summary

- One thread: a slow command slows everyone.
- Replace `KEYS` with `SCAN`; block dangerous commands.
- Big keys: buckets, `UNLINK`, partial reads.
- Hot keys: L1 local cache, key replicas, replica reads.
- Investigate: client timeouts → `SLOWLOG` → `INFO` (memory, fork, CPU) → network.

## Follow-up questions

- **Redis used as a rate limiter is raising API p99?** Short timeouts + fail-open, or count locally and sync periodically.
- **How do you prevent big keys up front?** A size convention (e.g. ≤ 10 KB, ≤ 5,000 elements) checked in review.
- **Trap:** "Redis Cluster solves hot keys." Cluster spreads keys, not a single key.
