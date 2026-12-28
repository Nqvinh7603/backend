---
title: "How do read-through, write-through, write-back and write-around differ?"
level: mid
access: pro
order: 170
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
  wrong:
    - "Write-through still writes the DB on every view, so the DB takes the full write load. It fits when no data may be lost."
    - "Write-around sends every view straight to the DB, exactly the write load you want to avoid."
    - "Read-through is a read strategy: it says how the cache loads on a miss, not how writes are handled."
---

## Short answer

Write-through writes the cache and the DB together. Write-back writes only the cache and updates the DB later in batches. Write-around writes the DB and skips the cache. Read-through is about reads: the cache loads from the DB itself on a miss.

```mermaid
flowchart TD
  Q{"Huge write volume,<br/>can lose a little?"} -->|"yes"| WB["Write-back"]
  Q -->|"no"| R{"Read right after writing?"}
  R -->|"always"| WT["Write-through"]
  R -->|"rarely"| WA["Write-around"]
  R -->|"default"| CA["Cache-aside, delete key"]
```

**3 points to say:**

1. Write-back is fastest but can lose data.
2. Write-through can still drift from the DB.
3. With Redis, the default is cache-aside.

## 1. Write-through vs write-back for a view counter

A post gets 1,000 views in 5 seconds. With write-through, each view is a cache write plus an `UPDATE`, so the DB runs all 1,000 statements. Write-back adds them up in Redis and at the fifth second runs a single `UPDATE ... SET views = views + 1000`.

The price: if Redis dies before the flush, whatever was still adding up is gone. View counts and analytics can live with that.

## 2. When to use write-through and when to use write-around

If the data is always read right after it is written, write-through fits: system config changes once and every request reads it. You pay with slower writes, since there are two of them, and with a cache that also holds things nobody reads.

Logs are the opposite, written constantly and rarely opened. Send them straight to the DB (write-around) and let the occasional reader take one miss.

## 3. Redis can't load from your DB: use cache-aside

On a miss Redis just returns nil. For a cache that loads itself you need a layer that can call the DB, such as Caffeine's `LoadingCache` running inside the app. With Redis, your own code reads the DB on a miss and deletes the key on a write, which is cache-aside. Start there and move away only when the write load forces you to.

## Follow-up questions

- **An example for each strategy?** Write-back for counters, write-around for logs, write-through for very read-heavy config.
- **How does write-back avoid losing data?** Push events into Kafka and let a consumer write the DB.
- **Trap:** Believing write-through keeps the cache and DB in step. The two writes share no transaction, so if one fails halfway they drift apart.
