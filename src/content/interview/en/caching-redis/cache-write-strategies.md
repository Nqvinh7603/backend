---
title: "How do read-through, write-through, write-back and write-around differ?"
level: mid
access: free
order: 150
subtopic: cache-basics
tags: [write-through, write-back, cache-patterns]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, redis-counters-at-scale]
quiz:
  question: "A view counter is extremely write-heavy and can lose a few seconds of counts if the cache dies. Which write strategy fits best?"
  options:
    - "Write-back: write to the cache, flush to the DB in batches"
    - "Write-through: write cache and DB synchronously every time"
    - "Write-around: write straight to the DB, skipping the cache"
    - "Read-through: the cache loads from the DB itself on a miss"
  answer: 0
  why: "Write-back batches many writes, at the cost of losing whatever was not flushed, which fits view counts. Write-through still writes the DB every time so it cuts no write load, and read-through is a read strategy."
---

## Short answer

**Read-through**: the cache loads from the DB itself on a miss. **Write-through**: write cache and DB **synchronously**. **Write-back**: **write only the cache**, the DB is updated in batches later. **Write-around**: write straight to the DB, **skipping the cache**.

```mermaid
flowchart TD
  Q{"Very heavy writes,<br/>can lose a little?"} -->|"yes"| WB["Write-back"]
  Q -->|"no"| R{"Read right after write?"}
  R -->|"always"| WT["Write-through"]
  R -->|"rarely"| WA["Write-around"]
  R -->|"sometimes, the default"| CA["Cache-aside, delete key"]
```

**3 points to say:**

1. **Write-through** writes both synchronously: the cache is always fresh but **write latency is high**; **write-around** skips the cache, so a read right after the write misses.
2. **Write-back** batches writes (like/view counters, analytics) but **can lose data** if the cache dies before it flushes.
3. With Redis the default is **cache-aside**; choose by **read/write ratio** and **how much data loss you can tolerate**.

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

## Follow-up questions

- **Which example suits each?** Write-back for counters, write-around for logs/audit, write-through for very read-heavy config.
- **How do you make write-back not lose data?** Periodic flushes + AOF, or push events to Kafka and let a consumer write the DB.
- **Trap:** "Write-through guarantees cache and DB always match." The two writes share no transaction, so they can still diverge.
