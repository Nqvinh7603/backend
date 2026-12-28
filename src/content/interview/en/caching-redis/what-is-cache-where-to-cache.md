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

A cache is a temporary copy of frequently read data, kept somewhere faster to read than the source. The DB does less work. In return the copy can be stale, so you have to delete or refresh it (invalidation).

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

## 1. One JOIN runs 1,000 times for the same result

The page for product 123 needs a 50 ms JOIN. If 1,000 people open it, the DB repeats the same work 1,000 times. Store the result in Redis after the first read (a cache miss) and everyone else gets it in 0.2–0.5 ms (a cache hit). In the app's own memory with Caffeine it takes around 100 ns.

An indexed query already finishes in 1–5 ms, so Redis buys you much less there.

## 2. The price changed but the page shows the old one

An admin updates the price in the DB, and the copy in Redis stays as it was. So a write has to delete the key, with a TTL in case someone forgets. When the cache is full it pushes some keys out by itself (eviction). Losing a key loses no data: the next read loads it from the DB.

## 3. What each layer holds, from browser to DB

| Layer | Example | What it caches |
|---|---|---|
| Browser | `Cache-Control`, `ETag` | static files, GET responses |
| CDN | Cloudflare | images, JS/CSS, public pages |
| In the app | Caffeine | config, small very hot lists |
| Distributed cache | Redis | objects, sessions, counters |
| In the DB | buffer pool | data pages (the DB handles it) |

The closer to the user, the faster the read and the harder it is to clear: your server can't reach a file in a customer's browser.

## Follow-up questions

- **How do you measure it?** Hit rate per key type, p99 before and after, how much DB load dropped.
- **What if the cache dies?** The DB must survive at least briefly, or you need load limits.
- **Trap:** Adding a cache the moment something is slow leaves the missing index or the N+1 in place, and it comes back whenever the cache is empty.
