---
title: "How does TTL work in Redis, and what happens when Redis runs out of memory?"
level: mid
access: free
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
---

## Short answer

Expired keys are **not deleted immediately**: Redis **deletes lazily** when someone touches the key and **actively** by sampling periodically. On hitting `maxmemory` it applies `maxmemory-policy`: the default **`noeviction`** rejects writes; a cache should use **`allkeys-lru`** or **`allkeys-lfu`**.

```mermaid
flowchart TD
  W["Write command"] --> M{"At maxmemory?"}
  M -->|"not yet"| OK["Normal write"]
  M -->|"noeviction"| E["OOM error"]
  M -->|"allkeys-lru or lfu"| V["Evict rarely used keys"]
  M -->|"volatile-*"| T["Evict only keys with TTL"]
```

**3 points to say:**

1. Expiry = **lazy** (checked on read) + **active** (about 10 times a second, sampling 20 keys); RAM is **not freed the very second** a key expires.
2. **Replicas don't expire keys themselves**; they wait for a `DEL` from the master.
3. Redis LRU is **approximate** (samples 5 keys); **LFU** resists a one-off scan pushing hot data out.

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

## Follow-up questions

- **How high should `maxmemory` be?** About 70–80% of the machine's RAM, leaving room for BGSAVE forks and fragmentation.
- **What do you monitor?** `evicted_keys` and `expired_keys`; steadily rising evictions mean the cache is too small. Add jitter to TTLs so keys don't expire en masse.
- **Trap:** "When a key expires, its RAM is freed that very second." It depends on lazy/active expiration.
