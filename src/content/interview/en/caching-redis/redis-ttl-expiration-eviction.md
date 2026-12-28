---
title: "How does TTL work in Redis, and what happens when Redis runs out of memory?"
level: mid
access: pro
order: 240
subtopic: redis-core
tags: [ttl, eviction, lru, lfu]
posts: [redis-ben-trong-vi-sao-nhanh, su-co-cache-avalanche-breakdown-penetration]
related: [cache-avalanche-breakdown, redis-latency-hot-key-big-key, redis-replication-sentinel-cluster, cache-ttl-too-short-too-long]
quiz:
  question: "Redis is used as a cache, hits `maxmemory`, and `maxmemory-policy` is still the default. What happens to a new `SET`?"
  options:
    - "It is rejected with an OOM error, since the default is `noeviction`"
    - "It succeeds, Redis evicts the least recently used key"
    - "It succeeds, Redis evicts the keys closest to expiry first"
    - "It succeeds, Redis spills the overflow to disk"
  answer: 0
  why: "The default `maxmemory-policy` is `noeviction`: writes fail when memory is full. A cache must set `allkeys-lru` or `allkeys-lfu` itself; Redis never spills to disk."
  wrong:
    - "That is `allkeys-lru`, which you must set yourself. By default Redis evicts nothing."
    - "Evicting keys nearest expiry first is the `volatile-ttl` policy, which you must turn on."
    - "Redis keeps all data in RAM. Disk is only for persistence (RDB, AOF), not for overflow."
---

## Short answer

An expired key is not deleted at once; it goes when someone reads it or when a periodic sweep finds it. At `maxmemory` the default `noeviction` makes writes fail, so a cache should set `allkeys-lru` or `allkeys-lfu`.

```mermaid
flowchart TD
  W["Write command"] --> M{"At maxmemory?"}
  M -->|"not yet"| OK["Write normally"]
  M -->|"noeviction"| E["OOM error"]
  M -->|"allkeys-lru, lfu"| V["Evict rarely used keys"]
```

**3 points to say:**

1. A cache must change `maxmemory-policy` itself.
2. Expiry does not free RAM at that exact second.
3. LFU keeps hot keys in.

## 1. The OOM error and choosing a `maxmemory-policy`

`OOM command not allowed when used memory > 'maxmemory'` shows up in the log when Redis is full and `maxmemory-policy` is still the default. Reads work, but each `SET` is refused. Redis does not spill to disk. To let it drop keys, choose a policy:

| Policy | Meaning |
|---|---|
| `noeviction` | writes fail; fits when Redis is the primary store |
| `allkeys-lru` | evict the least recently used key |
| `allkeys-lfu` | evict the least frequently used key |
| `volatile-ttl` | evict the key with a TTL closest to expiry |
| `volatile-lru`, `volatile-lfu` | as above, but only among keys with a TTL |

## 2. Expired keys still sit in RAM

Set `EX 60` and after 60 seconds `GET` returns nil, but the memory may not be back yet. Redis deletes the key only when a command touches it or when a background sweep comes across it. There are about 10 sweeps a second, each sampling 20 keys that have a TTL. Replicas don't delete on their own; they wait for a `DEL` from the master.

## 3. How LRU and LFU choose keys to evict

LRU looks only at when a key was last used. If a nightly job skims a million cold keys, to LRU they were all "just used", and hot keys can be evicted. LFU (since Redis 4) counts how often a key is used, with the count decaying over time, so a key read only once still goes first.

Both are approximate: when Redis needs room it samples 5 keys and evicts the best candidate.

## Follow-up questions

- **How high should `maxmemory` be?** About 70–80% of the machine's RAM, leaving room for snapshots.
- **What do you monitor?** A steadily rising `evicted_keys` means the cache is too small.
- **Trap:** Choosing `volatile-lru` when your keys have no TTL. Nothing may be evicted, so writes still fail with OOM.
