---
title: "What are cache avalanche and cache breakdown (hot key expiry), and how do you handle them?"
level: mid
access: pro
order: 320
subtopic: cache-failures
tags: [cache-avalanche, cache-stampede, resilience]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-penetration-bloom-filter, redis-ttl-expiration-eviction, multi-level-cache-local-redis]
quiz:
  question: "One extremely hot homepage key expires, and thousands of requests miss at once and all query the DB. What is the most on-target fix?"
  options:
    - "Let only one request reload (single-flight or a lock); the rest wait or serve the stale copy"
    - "Add jitter to TTLs so keys expire at different times"
    - "Cache a null value with a short TTL to stop repeated misses"
    - "Put a Bloom filter in front of the cache to block DB requests"
  answer: 0
  why: "This is breakdown (stampede) of one hot key: collapse the reloads into one. Jitter fixes avalanche (many keys expiring together); null caching and Bloom filters fix penetration."
  wrong:
    - "Jitter fixes avalanche, where many keys expire together. Here it is one key, so spreading TTLs does not cut the misses."
    - "Null caching is for keys missing from the DB (penetration). The homepage key has real data; thousands just reload it at once."
    - "A Bloom filter only blocks keys that do not exist. The homepage key is real, so the filter lets every request through."
---

## Short answer

**Avalanche**: many keys expire at once (or the cache goes down) and the load hits the DB. **Breakdown**: **one very hot key** expires and thousands of requests all rush to reload it.

```mermaid
flowchart TD
  M["Misses flood the DB"] --> Q{"Cause?"}
  Q -->|"many keys expire together"| A["TTL with jitter"]
  Q -->|"one hot key expires"| B["Only one request reloads"]
  Q -->|"whole cache cluster down"| C["Circuit breaker"]
```

**3 points to say:**

1. Add a random amount to the TTL so keys do not expire together.
2. Hot key: only one request reloads it.
3. Cache down: cap the load sent to the DB.

## 1. How do the three differ?

Like a whole class handing in work in the same minute (avalanche), or the whole class asking the same single question (breakdown).

| Problem | Cause | Fix |
|---|---|---|
| Avalanche | many keys expire at once | TTL + jitter |
| Breakdown | one hot key expires | single-flight, early refresh |
| Penetration | asking for keys that do not exist | cache empty values, Bloom filter |

## 2. How do you stop a breakdown?

Only one request reloads from the DB; the rest wait or get the old copy.

```text
SET lock:product:42 <token> NX PX 3000   # only one instance reloads
```

Inside one JVM, Caffeine `LoadingCache` already merges loads of the same key.

## 3. Redis goes down at peak time: what do you do?

- Short timeouts and a circuit breaker so threads do not hang.
- Cap the requests that reach the DB; do not let all of them "fall back to the DB".
- Serve old or default data for minor features; protect key flows such as payments.

## Follow-up questions

- **How do you warm the cache after a deploy?** Preload the hottest keys and ramp traffic up gradually.
- **The lock expires before the reload finishes?** Another request reloads too; set `PX` longer than the load time.
- **Trap:** "Adding Redis replicas prevents avalanches." When keys expire together, replicas do not help.
