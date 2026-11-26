---
title: "How do read-through, write-through, write-back and write-around differ?"
level: mid
access: free
order: 50
tags: [write-through, write-back, cache-patterns]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, redis-counters-at-scale]
---

## Short answer

Read-through: the cache loads from the DB on a miss, and the app only talks to the cache. Write-through: write to cache and DB synchronously and return after both. Write-back (write-behind): write only to the cache and update the DB asynchronously in batches later. Write-around: write straight to the DB, skip the cache, and let the next read load it.

## Deep dive

| Strategy | Write latency | Consistency | Risk |
|---|---|---|---|
| Write-through | Higher (2 writes) | Cache always fresh | Cache fills with data nobody reads |
| Write-back | Very low | DB lags the cache | Data loss if the cache dies before flushing |
| Write-around | Same as DB write | Read-after-write misses | Good for write-heavy, rarely re-read data |
| Cache-aside (delete key) | Same as DB write | Small stale window | Reader/writer races |

Read-through and write-through usually come together when you have a "smart" cache layer (Caffeine `LoadingCache`, Hazelcast/Coherence with a `MapStore`). With Redis the app almost always does cache-aside, because Redis does not know how to read your DB.

Write-back pays off when write volume is too high for the DB to take one by one: like/view counters, analytics, GPS positions. You fold many changes into one DB write every few seconds. In exchange you accept losing some data on a crash (or buffer in a durable log like Kafka instead of RAM), and you must handle ordering and idempotency when flushing.

Write-through does not solve consistency either: if the DB write succeeds and the cache write fails (or vice versa), they diverge. That is why many teams default to cache-aside + delete key + TTL.

## Tips & follow-ups

- Tie each strategy to a real case: write-back for counters, write-around for logs/audit, write-through for read-heavy config.
- Follow-up: how do you avoid losing data with write-back? Periodic flush + AOF, or push events to Kafka and let a consumer write the DB.
- Senior point: choose by read/write ratio and tolerance for data loss, not by which pattern sounds fancier.
- **Common misconception:** write-through keeps cache and DB always in sync. The two writes are not in one transaction, so they can still diverge.
