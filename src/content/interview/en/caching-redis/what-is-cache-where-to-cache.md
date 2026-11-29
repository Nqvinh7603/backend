---
title: "What is a cache, which layers can you cache at, and when shouldn't you cache?"
level: junior
access: free
order: 110
subtopic: cache-basics
tags: [cache, cache-layers, latency]
posts: [cache-aside-va-invalidation, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-aside-pattern, multi-level-cache-local-redis, http-caching-cache-control-etag, when-not-to-use-cache]
---

## Short answer

A **cache** holds a **temporary copy** of data that is read often or expensive to compute, placed **closer to users or faster** than the source. Benefits: **lower latency**, **less DB load**, no recomputing heavy work. The price: data can be **stale**, one more thing to operate, and the **invalidation** problem (clearing the cache at the right time). Don't cache data that changes constantly, is rarely reread, or must always be exactly right.

## 1. An easy way to picture it?

A bookshop till has a small shelf with the 10 bestsellers:

- **Cache hit**: a customer asks for a bestseller, you grab it from under the counter.
- **Cache miss**: a rare title, you go to the warehouse (the DB); bring it out and put a copy on the shelf for next time.
- The shelf is small, so rarely asked-for books are put away (**eviction**); when a new edition comes out, the shelf copy must be replaced (**invalidation**).

## 2. How big is the speed gap?

| Read from | Typical time |
|---|---|
| In-process memory (Caffeine) | ~100 ns |
| Redis in the same datacenter | ~0.2–0.5 ms (one network round trip) |
| An indexed PostgreSQL query | ~1–5 ms |
| A heavy query joining many tables | 50 ms and up |
| A call to another region | 100 ms and up |

## 3. Which layers can you cache at?

| Layer | Example | What it caches |
|---|---|---|
| Browser | `Cache-Control`, `ETag` | Static files, GET responses |
| CDN | Cloudflare, CloudFront | Images, JS/CSS, public pages |
| Gateway / reverse proxy | Nginx `proxy_cache` | Read-heavy, rarely changing responses |
| In the application | Caffeine | Config, small catalogues, very hot data |
| Distributed cache | Redis, Memcached | Objects, sessions, counters, query results |
| Inside the DB | Buffer pool, page cache | Data pages (the DB handles it) |

## 4. When shouldn't you cache?

- Data that **changes faster than it's read** (GPS position every second): low hit rate, costly invalidation.
- **Nearly random** reads with no hot keys.
- Data that must be **exactly right** at read time: the balance when debiting, stock when confirming an order.
- Queries that are **already fast** (by primary key, a few ms) while the DB has headroom.
- Sensitive data when the cache isn't protected like the DB.

## Summary

- Cache = a temporary copy, faster or closer than the source.
- Gains: latency, DB load, computation; costs: staleness, invalidation.
- Many layers: browser, CDN, proxy, in-process, Redis, DB.
- Don't cache data that changes constantly, is rarely reread, or must be exact.

## Follow-up questions

- **How do you measure whether a cache works?** Hit rate per key type, p99 latency before/after, how much DB load dropped.
- **What if the cache dies?** Design so the DB can cope (at least briefly) or has load limits; otherwise the cache has become a hard dependency.
- **Trap:** "Slow? Add a cache." First check queries, indexes, N+1; a cache hides the problem rather than fixing it.

::::deep[Three questions before adding a cache]
1. **How stale may the data be?** The answer sets the TTL and whether you must delete on write.
2. **What is the key, and how many keys are hot?** If you can't answer, the hit rate is hard to predict; measure the access distribution first.
3. **When the cache is completely empty** (restart, flush), can the DB survive? If not, you need warm-up, request coalescing or load limits to avoid a cache stampede.
::::
