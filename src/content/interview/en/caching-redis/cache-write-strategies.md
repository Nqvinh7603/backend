---
title: "How do read-through, write-through, write-back and write-around differ?"
level: mid
access: free
order: 140
subtopic: cache-basics
tags: [write-through, write-back, cache-patterns]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, redis-counters-at-scale]
---

## Short answer

**Read-through**: the cache loads from the DB on a miss itself; the app only talks to the cache. **Write-through**: write the cache and the DB **synchronously**, returning only when both are done. **Write-back** (write-behind): **write only the cache**, and the DB is updated asynchronously in batches later. **Write-around**: write straight to the DB, **skipping the cache**, and let the next read load it.

## 1. How do the strategies compare?

| Strategy | Write latency | Consistency | Risk |
|---|---|---|---|
| Write-through | High (2 writes) | Cache always fresh | Cache also holds data nobody reads |
| Write-back | Very low | DB lags the cache | Data loss if the cache dies before flushing |
| Write-around | Same as a DB write | A read right after the write misses | Suits write-heavy, rarely re-read data |
| Cache-aside (delete key) | Same as a DB write | Small stale window | Reader/writer race |

## 2. Can Redis do read-through?

Read-through/write-through need **a cache layer that knows how to read the DB**: Caffeine `LoadingCache`, Hazelcast/Coherence with a `MapStore`. **Redis doesn't know how to read your DB**, so with Redis the app almost always does **cache-aside**.

## 3. When is write-back worth it?

When writes are **too many for the DB to take one by one**: like/view counters, analytics metrics, GPS positions. Merge many changes into **one DB write every few seconds**.

The cost:

- Accept **losing some data on a crash**, or use a durable queue (Kafka) instead of RAM.
- Handle **ordering and idempotency** when flushing.

## 4. Does write-through keep cache and DB always in sync?

**No.** If the DB write succeeds and the cache write fails (or vice versa), they diverge: the two writes aren't in one transaction. That's why many teams default to **cache-aside + delete key + TTL**.

## Summary

- Read-through: the cache loads itself. Write-through: both written synchronously.
- Write-back: cache only, batched flushes; can lose data.
- Write-around: skip the cache on write.
- With Redis, cache-aside is the default.
- Choose by read/write ratio and tolerance for data loss.

## Follow-up questions

- **Which example suits each?** Write-back for counters, write-around for logs/audit, write-through for very read-heavy config.
- **How do you make write-back not lose data?** Periodic flushes + AOF, or push events to Kafka and let a consumer write the DB.
- **Trap:** "Write-through guarantees cache and DB always match." The two writes share no transaction, so they can still diverge.
