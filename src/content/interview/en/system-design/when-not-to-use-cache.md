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

A cache pays off only when data is **read many times**, the business **accepts stale data**, and the source is **much costlier** than the cache. Missing one means added complexity.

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

## 1. A quick check before adding a cache?

Like a gold price chalked on a board: handy for customers to glance at, but at the moment of a trade you ask for the latest price.

| Question | A "no" means |
|---|---|
| Is a key read many times? | Low hit rate |
| Is data a few seconds old acceptable? | Must read the source |
| Is the source much slower? | The cache only adds a network hop |

## 2. Cases to avoid?

- **More writes than reads**: GPS positions every second.
- **Decisions needing the latest data**: stock deductions, balance checks. Even a 1-second TTL can be stale and cause **overselling**; read the **source inside the transaction**, use the cache only for display.
- **Queries slow from missing indexes**: fixing the query is cheaper.

## 3. What incidents does misuse cause?

- **Avalanche**: the DB handles only 20% of load, Redis restarts and the DB goes down too.
- **Data leaks**: caching by URL without the user in the key shows one user's data to another.

## Follow-up questions

- **Alternatives to caching?** Proper indexes, read replicas, precomputed summary tables.
- **What data decides it?** If 20% of keys get 80% of reads, caching works.
- **Trap:** "Cache just in case." Every cache is one more source of stale data.
