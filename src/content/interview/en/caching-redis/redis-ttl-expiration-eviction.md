---
title: "How does TTL work in Redis, and what happens when Redis runs out of memory?"
level: mid
access: free
order: 40
tags: [ttl, eviction, lru, lfu]
posts: [redis-ben-trong-vi-sao-nhanh, su-co-cache-avalanche-breakdown-penetration]
related: [cache-avalanche-breakdown, redis-latency-hot-key-big-key, redis-replication-sentinel-cluster]
---

## Short answer

An expired key is not deleted immediately: Redis deletes lazily (when someone accesses the key) and actively by periodically sampling random keys that have a TTL. When it hits `maxmemory`, Redis applies `maxmemory-policy`: the default `noeviction` rejects writes; for a cache you should pick `allkeys-lru` or `allkeys-lfu`.

## Deep dive

### Expiration

- Lazy: on every read Redis checks the deadline and deletes the key if it has passed.
- Active: about 10 times a second it samples 20 keys with a TTL and deletes expired ones; if more than 25% of the sample was expired it repeats. So memory can hold "dead" keys for a while.
- Replicas do not expire keys themselves; they wait for a `DEL` from the master. Since Redis 3.2 a replica reports an expired key as missing on read, but memory is freed only when the master sends the `DEL`.

### Eviction

| Policy | Meaning |
|---|---|
| `noeviction` | OOM error on writes; right when Redis is the primary store |
| `allkeys-lru` / `allkeys-lfu` | Evict least recently / least frequently used keys |
| `volatile-lru` / `volatile-lfu` / `volatile-ttl` | Evict only keys with a TTL |
| `allkeys-random` | Random |

Redis LRU is approximate: it samples `maxmemory-samples` (default 5) keys and evicts the oldest. LFU (Redis 4+) uses a logarithmic counter that decays over time, so a one-off scan cannot push hot data out. W-TinyLFU (Caffeine) goes further: a small LRU window plus a frequency filter decides whether a new key is admitted at all, and usually gives the best hit rate for a local cache.

## Tips & follow-ups

- Set `maxmemory` to roughly 70–80% of host RAM, leaving room for fork during BGSAVE and for fragmentation.
- Watch `evicted_keys` and `expired_keys`; steadily rising evictions mean the cache is too small.
- Senior point: add jitter to TTLs so large batches of keys do not expire at the same moment.
- **Common misconception:** RAM is freed the second a key expires. In reality it depends on lazy/active expiration.
