---
title: "How does TTL work in Redis, and what happens when Redis runs out of memory?"
level: mid
access: free
order: 340
subtopic: redis-core
tags: [ttl, eviction, lru, lfu]
posts: [redis-ben-trong-vi-sao-nhanh, su-co-cache-avalanche-breakdown-penetration]
related: [cache-avalanche-breakdown, redis-latency-hot-key-big-key, redis-replication-sentinel-cluster, cache-ttl-too-short-too-long]
---

## Short answer

Expired keys **aren't deleted immediately**: Redis deletes **lazily** (when a key is accessed) and **actively** by periodically sampling random keys that have a TTL. When it hits `maxmemory`, Redis applies `maxmemory-policy`: the default **`noeviction`** rejects writes; for a cache choose **`allkeys-lru`** or **`allkeys-lfu`**.

## 1. When are expired keys removed?

- **Lazy**: on every read, Redis checks the expiry and deletes the key if it's past.
- **Active**: about 10 times a second, it samples 20 keys with TTLs and deletes expired ones; if more than 25% were expired, it repeats.
- So memory **can hold "dead" keys** for a while.

**Replicas don't expire keys themselves**; they wait for a `DEL` from the master. Since Redis 3.2, replicas report expired keys as missing on read, but memory is freed only when the master sends the `DEL`.

## 2. What are the eviction policies?

| Policy | Meaning |
|---|---|
| `noeviction` | OOM errors on writes; right when Redis is the primary store |
| `allkeys-lru` / `allkeys-lfu` | Evict the least recently / least frequently used key |
| `volatile-lru` / `volatile-lfu` / `volatile-ttl` | Evict only keys with a TTL |
| `allkeys-random` | Random |

## 3. How accurate are Redis's LRU and LFU?

- **Approximate LRU**: sample `maxmemory-samples` (5 by default) keys and evict the oldest.
- **LFU** (Redis 4+): a logarithmic counter that decays over time, **resisting a one-off scan** that would push out hot data.
- **W-TinyLFU** (Caffeine): a small LRU window + a frequency filter deciding whether a new key gets in; usually the best hit rate for local caches.

## Summary

- Expiry = lazy deletion + sampled active deletion.
- RAM isn't freed at the exact expiry second.
- Replicas wait for `DEL` from the master.
- Default `noeviction`; caches use `allkeys-lru`/`allkeys-lfu`.
- LFU resists scans; Caffeine uses W-TinyLFU.

## Follow-up questions

- **How high should `maxmemory` be?** About 70–80% of the machine's RAM, leaving room for BGSAVE forks and fragmentation.
- **What do you monitor?** `evicted_keys` and `expired_keys`; steadily rising evictions mean the cache is too small. Add jitter to TTLs so keys don't expire en masse.
- **Trap:** "When a key expires, its RAM is freed that very second." It depends on lazy/active expiration.
