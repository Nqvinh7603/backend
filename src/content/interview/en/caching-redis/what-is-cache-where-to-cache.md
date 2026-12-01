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
---

## Short answer

A **cache** is a **temporary copy** of data that is read often or costly to compute, placed **closer to the user or faster** than the source. Gains: **lower latency, less DB load**; costs: data can be **stale** and you must handle **invalidation**.

```mermaid
flowchart TD
  B["Browser"] -->|"miss"| C["CDN"]
  C -->|"miss"| G["Gateway, Nginx"]
  G --> A["App: Caffeine"]
  A -->|"miss"| R["Redis"]
  R -->|"miss"| D["DB, buffer pool"]
```

**3 points to say:**

1. Cache = a **temporary copy**, faster or closer than the source: Caffeine ~100 ns, Redis ~0.2–0.5 ms, an indexed query ~1–5 ms.
2. Gains: **latency, DB load, computation**; costs: **stale data**, one more thing to run, the **invalidation** problem.
3. Caches live at **many layers**: browser, CDN, proxy, in-app, Redis, DB; each layer caches a different kind of data.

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

## Follow-up questions

- **How do you measure whether a cache works?** Hit rate per key type, p99 latency before/after, how much DB load dropped.
- **What if the cache dies?** Design so the DB can cope (at least briefly) or has load limits; otherwise the cache has become a hard dependency.
- **Trap:** "Slow? Add a cache." First check queries, indexes, N+1; a cache hides the problem rather than fixing it.

::::deep[Three questions before adding a cache]
1. **How stale may the data be?** The answer sets the TTL and whether you must delete on write.
2. **What is the key, and how many keys are hot?** If you can't answer, the hit rate is hard to predict; measure the access distribution first.
3. **When the cache is completely empty** (restart, flush), can the DB survive? If not, you need warm-up, request coalescing or load limits to avoid a cache stampede.
::::
