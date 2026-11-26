---
title: "Hot keys, big keys and slow commands are pushing Redis p99 up: how do you find and fix them?"
level: senior
access: pro
order: 170
tags: [redis, latency, hot-key, big-key]
posts: [su-co-cache-avalanche-breakdown-penetration, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, multi-level-cache-local-redis, redis-counters-at-scale]
---

## Short answer

Because Redis executes commands on one thread, anything that holds that thread raises p99 for every client: O(N) commands like `KEYS *`, `HGETALL` on a big key, `DEL` of a key with millions of elements, the fork for BGSAVE, swapping. A hot key concentrates load on one node, so adding cluster nodes does not help. Fixes: ban O(N) commands, split big keys, delete with `UNLINK`, and absorb hot keys with a local cache or key replication.

## Deep dive

### Slow commands

- `KEYS *` walks the whole keyspace; with tens of millions of keys it blocks for seconds. Use `SCAN 0 MATCH user:* COUNT 1000` instead (cursor-based, may return duplicates so the client must dedupe). Use `rename-command` or ACLs to block `KEYS`, `FLUSHALL`.
- Find culprits with `SLOWLOG GET`, `LATENCY DOCTOR`, `INFO commandstats`.

### Big keys

E.g. a 5-million-field hash, a list of hundreds of MB, a string > 10 MB. They cause slow full reads, network spikes, blocking deletes, stuck slot migrations and replication lag. Detect with `redis-cli --bigkeys` / `--memkeys` or by analysing an RDB file. Fix by bucketing (`user:{id}:events:{yyyymmdd}`), reading in pieces with `HSCAN`, deleting with `UNLINK`, and enabling `lazyfree-lazy-eviction`, `lazyfree-lazy-expire`.

### Hot keys

A key taking 200K QPS lives in one slot, on one node, on one core. Adding nodes cannot split a single key. Options: an L1 local cache of a few seconds in the app (most effective), replicate it as `key#0..key#N` spread over slots and read a random copy, read from replicas. Detect with `redis-cli --hotkeys` (needs an LFU policy) or client-side stats.

### Infrastructure causes

Swap (keep `maxmemory` below RAM, disable swap), Transparent Huge Pages slowing fork, AOF fsync on slow disks, noisy neighbours on VMs.

## Tips & follow-ups

- Walk through the investigation order: client timeouts → `SLOWLOG` → `INFO` (memory, fork, CPU) → network.
- If a Redis-backed rate limiter is raising API p99: short timeouts and fail-open, or count locally and sync periodically.
- Senior point: set key size conventions (e.g. ≤ 10 KB, ≤ 5000 elements) and check them in review.
- **Common misconception:** Redis Cluster fixes hot keys automatically. Cluster splits keys, not a single key.
