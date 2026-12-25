---
title: "Caching & Redis"
description: "Cache-aside, invalidation, cache failure modes, Redis data structures, persistence, clustering, distributed locks and rate limiting."
order: 130
concise: true
subtopics:
  - id: cache-basics
    title: "Caching basics"
    description: "Where to cache, cache-aside, @Cacheable, TTLs, write strategies, multi-level caches."
  - id: redis-core
    title: "Redis internals"
    description: "Data types, single thread, TTL and eviction, persistence, pipelines, Lua."
  - id: cache-failures
    title: "Consistency and cache failures"
    description: "Delete or update, races with the DB, avalanche, breakdown, penetration, refreshing before expiry."
  - id: redis-patterns
    title: "Locks, counters, rate limits and queues"
    description: "Distributed locks, fencing tokens, rate limiters, counters, Redis as a queue."
  - id: redis-ops
    tier: extended
    title: "Running Redis"
    description: "Sentinel, Cluster, hot keys and big keys."
---
