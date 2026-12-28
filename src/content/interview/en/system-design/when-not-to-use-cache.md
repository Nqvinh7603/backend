---
title: "In which cases should you NOT use a cache when designing a system?"
level: mid
access: pro
order: 240
subtopic: building-blocks
tags: [cache, trade-off, consistency]
posts: [cache-aside-va-invalidation, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [what-is-cache-where-to-cache, cache-db-consistency-race, cache-ttl-too-short-too-long, slow-service-optimization-order]
quiz:
  question: "When placing an order, the system needs the stock level to decide whether it can deduct. Where should it read that from?"
  options:
    - "From the cache, since stock is read very often"
    - "From the source inside the transaction; the cache is for display only"
    - "From a cache with a 1-second TTL, which is accurate enough"
    - "From the CDN to take load off the DB"
  answer: 1
  why: "A decision that needs the latest data must read the source inside the transaction, since even a 1-second cache can be stale and oversell. The cache is still fine for the number shown on the product page."
  wrong:
    - "Heavy reads justify caching the displayed number. The deduct decision needs the latest value, and a cache may be stale."
    - "Within that second many orders can all see stock left and all deduct, which oversells."
    - "A CDN caches shared responses for everyone; it is staler than an app cache and takes no part in a transaction."
---

## Short answer

A cache is worth it when data is read many times, the business accepts slightly old values, and the source is much slower than the cache. If one of these is missing, don't add it.

```mermaid
flowchart TD
  Q{"All 3 conditions met?"} -->|"one missing"| N["Don't cache"]
  Q -->|"yes"| S{"Slow because of a bad query?"}
  S -->|"yes"| F["Fix query, index first"]
  S -->|"no"| C["Cache, DB still survives<br/>an empty cache"]
```

**3 points to say:**

1. Writes exceed reads: don't cache.
2. Important decisions read the source.
3. Fix the query before caching it.

## 1. Caching GPS positions gives a hit rate near 0

The driver app sends coordinates every second, while the customer's map reads them once every five seconds. With cache-aside, the key has been deleted five times between two reads, so every read misses. The DB gets no relief, and each read now pays for an extra Redis call.

## 2. Stock deductions must rely on the number in the DB

One item is left, and the cache has a 1-second TTL. Within that second two orders both read 1 and both deduct, so you oversell. The check and the deduction belong in a transaction in the DB:

```sql
UPDATE stock SET qty = qty - 1
WHERE product_id = 42 AND qty >= 1;   -- 0 rows updated: out of stock
```

The number shown on the product page can still be cached, since being a few seconds old doesn't break an order.

## 3. A cache hides a query with a missing index

An index makes every read fast. With a cache on top, misses are still slow and the DB comes to depend on the cache. An 80% hit rate means the DB sees only 20% of reads; when Redis restarts, its read load grows five times and the DB may go down too. Fix the query first, then add a cache only if the DB can cope while the cache is empty.

## Follow-up questions

- **What can you use instead of a cache?** Proper indexes, read replicas, or precomputed summary tables.
- **Which numbers help you decide?** How reads spread across keys. If 20% of keys take 80% of reads, a cache will help.
- **Trap:** Cache by URL and forget the user in the key, and one person sees another person's data, which is much worse than a slow page.
