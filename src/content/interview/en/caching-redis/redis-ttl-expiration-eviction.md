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

An expired key is **not deleted at once**: Redis deletes it when someone reads it, and in periodic sampled sweeps. At `maxmemory` the default **`noeviction`** fails writes; a cache should set **`allkeys-lru`** or **`allkeys-lfu`**.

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
3. LFU resists a scan pushing hot keys out.

## 1. When is an expired key deleted?

Like expired food in a fridge: it only gets thrown out when someone opens it and notices, or at the regular clean-out.

- **On read**: Redis checks the expiry and deletes if past it.
- **Periodic sweep**: about 10 times per second it samples 20 keys with a TTL and deletes the expired ones.

Replicas do not delete on their own; they wait for a `DEL` from the master.

## 2. What are the eviction policies?

| Policy | Meaning |
|---|---|
| `noeviction` | writes fail; fits when Redis is the primary store |
| `allkeys-lru` / `allkeys-lfu` | evict the least recently / least frequently used |
| `volatile-*` | only evict keys that have a TTL |

## 3. How accurate is Redis's LRU?

Approximate: it samples 5 keys and evicts the oldest. LFU (Redis 4+) counts frequency with decay over time, so a one-off scan cannot push hot keys out.

## Follow-up questions

- **How high should `maxmemory` be?** About 70–80% of the machine's RAM, leaving room for snapshots.
- **What do you monitor?** A steadily rising `evicted_keys` means the cache is too small.
- **Trap:** "An expired key frees RAM immediately." It depends on when it is read or swept.
