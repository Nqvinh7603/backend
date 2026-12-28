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

Past a soft expiry, keep serving the old copy while one request reloads it in the background (stale-while-revalidate). The cost is that reads are sometimes slightly stale.

```mermaid
flowchart TD
  R["Request reads key"] --> F{"Past soft expiry?"}
  F -->|"no"| V["Return value"]
  F -->|"yes"| L{"Got the lock?"}
  L -->|"yes"| B["Return old copy + reload in background"]
  L -->|"no"| V
```

**3 points to say:**

1. Short soft expiry inside the value, much longer real TTL.
2. One request reloads, everyone else reads the old copy.
3. Only for data that may be slightly stale.

## 1. The lock protects the DB, but requests still wait

The home page gets 2,000 requests per second and its key takes 2 seconds to load. When the key expires, one request wins the lock and goes to load it. The DB runs a single query, yet the roughly 4,000 requests that arrive in those 2 seconds all wait, and p99 spikes.

For nobody to wait, the old copy has to be in the cache still when the reload starts.

## 2. Storing a soft expiry, `expiresAt`, in the value

The value in Redis carries an extra `expiresAt` field, say 1 minute ahead, while the key's TTL is 10 minutes. A request that finds `expiresAt` in the past tries to take the lock. If it gets it, it hands the reload to a background thread, and then it returns the old copy right away like every other request.

A variant called XFetch needs no lock: the closer the expiry, the more likely each read is to trigger a reload. Soft expiry is easier to read and debug, so start there.

## 3. Caffeine ships with `refreshAfterWrite`

For a cache inside the JVM you don't have to write any of this:

```java
LoadingCache<String, Page> cache = Caffeine.newBuilder()
    .refreshAfterWrite(Duration.ofMinutes(1))   // after 1 minute: next read gets the old value, reload runs async
    .expireAfterWrite(Duration.ofMinutes(10))   // dropped only after 10 minutes
    .build(key -> pageService.load(key));
```

The very first read, with nothing cached yet, still waits. If you know the few hottest keys in advance, a scheduled job that reloads them is the simplest option of all.

## Follow-up questions

- **Avalanche vs breakdown?** See [cache avalanche and breakdown](https://steelreed.com/en/interview/caching-redis/cache-avalanche-breakdown/).
- **The background reload fails?** Keep the old copy a little longer and log the error; don't delete the key.
- **Trap:** Use this for balances, stock or checkout prices and customers pay based on an old number. Those must be read fresh.
