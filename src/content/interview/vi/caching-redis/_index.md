---
title: "Caching & Redis"
description: "Cache-aside, invalidation, sự cố cache, cấu trúc dữ liệu Redis, persistence, cluster, distributed lock và rate limit."
order: 130
concise: true
subtopics:
  - id: cache-basics
    title: "Cache cơ bản"
    description: "Cache ở đâu, cache-aside, @Cacheable, TTL, chiến lược ghi và cache nhiều tầng."
  - id: redis-core
    title: "Redis bên trong"
    description: "Kiểu dữ liệu, đơn luồng, TTL và eviction, persistence, pipeline và Lua."
  - id: cache-failures
    title: "Nhất quán và sự cố cache"
    description: "Xoá hay update cache, race với DB, avalanche, breakdown, penetration, làm mới trước khi hết hạn."
  - id: redis-patterns
    title: "Lock, đếm, rate limit và hàng đợi"
    description: "Distributed lock, fencing token, rate limiter, bộ đếm và Redis làm queue."
  - id: redis-ops
    tier: extended
    title: "Vận hành Redis"
    description: "Sentinel, Cluster, hot key và big key."
---
