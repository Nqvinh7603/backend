---
title: "A lock stops the cache stampede, but every time the hot key expires p99 spikes. How do you make sure nobody waits for the reload?"
level: senior
access: pro
order: 350
subtopic: cache-failures
tier: extended
tags: [cache-stampede, thundering-herd, refresh-ahead, stale-while-revalidate, caffeine]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-avalanche-breakdown, multi-level-cache-local-redis, redis-ttl-expiration-eviction]
quiz:
  question: "The home page key takes 2 seconds to load. With a `SET NX` lock, requests wait 2 seconds every time it expires. What keeps p99 low?"
  options:
    - "Raise the TTL to 24 hours so it rarely expires"
    - "Drop the lock so every request reloads in parallel"
    - "A soft expiry inside the value: past it, serve the old copy and let one request reload in the background"
    - "Add Redis replicas to spread reads"
  answer: 2
  why: "Stale-while-revalidate: nobody waits because the old copy is still served, and only one request (holding the lock) reloads in the background. A long TTL keeps data stale for long, dropping the lock causes the stampede, and replicas don't help when the key expires."
  wrong:
    - "A 24-hour TTL keeps homepage data stale longer, and at each expiry requests still wait 2 seconds."
    - "Without the lock every request reloads, which is the stampede itself. Each still takes 2 seconds and the DB gets more load."
    - "Replicas only spread reads. Once the key expires it misses on every replica, and requests still wait for the reload."
---

## Short answer

Don't let a hot key **actually expire**. **Refresh early**: serve the old copy while one request reloads in the background (**stale-while-revalidate**), or reload early with a probability that grows near expiry. The cost: reads are sometimes slightly stale.

```mermaid
flowchart TD
  R["Request reads key"] --> F{"Past soft expiry?"}
  F -->|"no"| V["Return value"]
  F -->|"yes"| L{"Got the lock?"}
  L -->|"yes"| B["Return old copy + reload in background"]
  L -->|"no"| V
```

**3 points to say:**

1. Soft expiry inside the value, real TTL longer.
2. One request reloads, everyone else reads the old copy.
3. Only for data that tolerates being slightly stale.

## 1. Three ways to refresh early

Like a coffee shop brewing a new pot when the old one is a quarter full, instead of letting it run dry and making customers wait.

| Approach | What it does |
|---|---|
| Soft (logical) expiry | store `expiresAt` in the value, longer Redis TTL; past soft expiry, reload in the background |
| Probabilistic early expiry (XFetch) | the closer to expiry, the likelier each read reloads; no lock needed |
| Refresh-ahead in the JVM | Caffeine `refreshAfterWrite` |

## 2. What Caffeine looks like

```java
LoadingCache<String, Page> cache = Caffeine.newBuilder()
    .refreshAfterWrite(Duration.ofMinutes(1))   // after 1 minute: next read gets the old value, reload runs async
    .expireAfterWrite(Duration.ofMinutes(10))   // dropped only after 10 minutes
    .build(key -> pageService.load(key));
```

## 3. When not to use it

- Balances, stock, prices at checkout: must read fresh, never serve stale.
- Rarely read keys: background refresh costs work nobody benefits from.
- Known top keys: a background job refreshing them on a schedule is simpler.

## Follow-up questions

- **Avalanche vs breakdown?** See [cache avalanche and breakdown](https://steelreed.com/en/interview/caching-redis/cache-avalanche-breakdown/).
- **The background reload fails?** Keep the old copy a little longer and log the error; don't delete the key.
- **Trap:** "A lock is enough." A lock protects the DB, but every request still waits for the loader.
