---
title: "In which cases should you NOT use a cache when designing a system?"
level: senior
access: pro
order: 440
subtopic: building-blocks
tags: [cache, trade-off, consistency]
posts: [cache-aside-va-invalidation, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [what-is-cache-where-to-cache, cache-db-consistency-race, cache-ttl-too-short-too-long, slow-service-optimization-order]
---

## Short answer

A cache only pays off when **the same data is read many times** within a window where **the business accepts it being stale**, and the source is **much more expensive** than the cache. Missing any of the three, a cache only adds complexity: **data written more than read**, **little re-reading** (scattered keys), **data that must be exactly right at read time** (a balance when debiting), **a source that is already fast**, or **a cache hiding a bad query** that should be fixed. A senior also asks: **can the system survive when the cache dies**?

## 1. A quick check before adding a cache?

| Question | A "no" means |
|---|---|
| Is a key read many times before it changes? | Low hit rate, a useless cache |
| Does the business accept data a few seconds old? | Every read must go to the source |
| Is reading the source noticeably slower or costlier? | The cache only adds a network hop |
| Can the DB survive a completely empty cache? | The cache has become a hard dependency |

## 2. Which specific cases should you avoid?

- **More writes than reads**: GPS positions every second, telemetry. Every write must delete the cache entry and almost no read hits.
- **Decisions that need the latest data**: decrementing stock, checking a balance, checking a permission that was just revoked. Reading the cache for display is fine; **the decision must read the source** inside a transaction.
- **Personalised, scattered data**: search results per filter combination, each combination seen by one person.
- **Queries slow because of a missing index or N+1**: fixing the query is cheaper and carries no stale-data risk.
- **Sensitive data** where the cache lacks the DB's encryption, access control and audit.

## 3. How does a misplaced cache cause incidents?

- **A hidden capacity dependency**: the DB handles only 20% of the load, so a Redis restart takes the DB down too (avalanche).
- **Hard-to-reproduce bugs**: users see stale data, only on some pods (local caches), only for a while.
- **Authorization bugs**: responses cached by URL without the user/tenant in the key, so one person sees another's data.

## Summary

- A cache needs three things: frequent re-reads, accepted staleness, an expensive source.
- Don't cache for decisions that need the latest data.
- Fix the query before caching it.
- Ask: can the DB survive an empty cache?

## Follow-up questions

- **What do you use instead?** The right index, read replicas, a materialized view or a precomputed summary table, more DB resources.
- **Is there a number to decide by?** Measure the access distribution: if 20% of keys take 80% of reads a cache works well; a flat distribution means it won't.
- **Trap:** "Cache it just in case, it might be needed later." Every cache is a source of stale data and one more thing to invalidate; add it when the numbers say so, not preemptively.

::::deep[A sample answer of about 45 seconds]
> "Before adding a cache I check three things: is a key read many times before it changes, how stale may the data be for the business, and is the source noticeably more expensive than the cache. I don't cache constantly written data like driver positions, I don't read the cache for decisions like decrementing stock or checking a balance, and if an API is slow because of a missing index I fix the index first. On a past project the team added Redis to a transaction history page, but the hit rate was only 8% because each person viewed their own history a few times a month; we removed the cache and added a composite index `(user_id, created_at)`, and p99 went from 900 ms to 40 ms. And whenever there is a cache, I check the DB survives an empty cache, with load limits or warm-up."
::::
