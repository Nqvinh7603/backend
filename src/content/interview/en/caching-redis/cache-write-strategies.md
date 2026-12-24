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

**Write-through**: write cache and DB **together**. **Write-back**: **write only the cache**, the DB later in batches. **Write-around**: write the DB, **skipping the cache**. **Read-through**: the cache loads the DB itself on a miss.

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

## 1. How do the strategies differ?

Like bookkeeping at a café: write every order in the ledger at once (write-through), jot on scrap paper and copy at day's end (write-back), or only write the ledger (write-around).

| Strategy | Write speed | Risk |
|---|---|---|
| Write-through | slow (2 writes) | the cache holds data nobody reads |
| Write-back | very fast | data lost if the cache dies before flushing to the DB |
| Write-around | same as a DB write | a read right after the write misses |

## 2. When is write-back worth it?

When writes are too many for the DB to take one by one: like/view counters, analytics numbers. Merge many changes into one DB write every few seconds; to avoid losing them, push through a durable queue such as Kafka.

## 3. Can Redis do read-through itself?

No, Redis does not know how to read your DB. Read-through needs a library such as Caffeine `LoadingCache`; with Redis the application does cache-aside.

## Follow-up questions

- **An example for each strategy?** Write-back for counters, write-around for logs, write-through for very read-heavy config.
- **How does write-back avoid losing data?** Push events into Kafka and let a consumer write the DB.
- **Trap:** "Write-through keeps cache and DB always in sync." The two writes are not one transaction, so they can still drift.
