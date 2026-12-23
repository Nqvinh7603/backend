---
title: "What is a cache, and which layers can you cache at?"
level: junior
access: free
order: 110
subtopic: cache-basics
tags: [cache, cache-layers, latency]
posts: [cache-aside-va-invalidation, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-aside-pattern, multi-level-cache-local-redis, http-caching-cache-control-etag, when-not-to-use-cache]
quiz:
  question: "A product page reads prices through Redis to be faster and offload the DB. What cost always comes with adding this cache layer?"
  options:
    - "Data can be stale and you must handle invalidation"
    - "The DB must switch to read-only mode"
    - "Source data is lost when the cache is cleared"
    - "Every write must go through the cache first"
  answer: 0
  why: "A cache is a temporary copy and the DB stays the source, so losing the cache loses no data; the cost is a copy that can be stale and needs invalidation. Writing through the cache is one strategy (write-through), not a requirement."
  wrong:
    - "The DB still takes writes as before. The cache only takes reads off it."
    - "The source data is in the DB. After a clear, the next read loads it again."
    - "That is write-through, one option among several. Cache-aside writes to the DB, then deletes the key."
---

## Short answer

A **cache** is a **temporary copy** of frequently read data, kept somewhere **faster** than the source. You gain **speed and less DB load**; the price is data that may be **stale** and the work of **invalidation**.

```mermaid
flowchart TD
  B["Browser"] -->|"miss"| C["CDN"]
  C -->|"miss"| G["Gateway, Nginx"]
  G --> A["App: Caffeine"]
  A -->|"miss"| R["Redis"]
  R -->|"miss"| D["DB, buffer pool"]
```

**3 points to say:**

1. The cache is a copy; the DB stays the source.
2. The price: stale data and invalidation.
3. Caches live at many layers.

## 1. What is an easy picture?

A bookshop till has a small shelf with the 10 bestsellers:

- **Cache hit**: a customer asks for a bestseller and gets it from under the counter.
- **Cache miss**: a rare book means a trip to the storeroom (DB), then it goes on the shelf for next time.
- The shelf is small, so rarely asked books get put away (**eviction**); a new edition means replacing the copy on the shelf (**invalidation**).

## 2. How much faster?

| Read from | Typical time |
|---|---|
| In-app memory (Caffeine) | ~100 ns |
| Redis in the same datacenter | ~0.2–0.5 ms |
| Indexed query | ~1–5 ms |
| Heavy JOIN query | 50 ms or more |

## 3. Which layers can cache?

| Layer | Example | What it caches |
|---|---|---|
| Browser | `Cache-Control`, `ETag` | static files, GET responses |
| CDN | Cloudflare | images, JS/CSS, public pages |
| In the app | Caffeine | config, small very hot lists |
| Distributed cache | Redis | objects, sessions, counters |
| In the DB | buffer pool | data pages (the DB handles it) |

## Follow-up questions

- **How do you measure it?** Hit rate per key type, p99 before and after, how much DB load dropped.
- **What if the cache dies?** The DB must survive at least briefly, or you need load limits.
- **Trap:** "Slow? Add a cache." Check queries, indexes and N+1 first; a cache hides the problem, it does not fix it.
