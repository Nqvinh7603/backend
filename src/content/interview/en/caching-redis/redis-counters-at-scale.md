---
title: "How would you design a like/view counter for millions of QPS?"
level: senior
access: pro
order: 460
subtopic: redis-patterns
tags: [counter, system-design, write-back]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-write-strategies, redis-latency-hot-key-big-key, redis-use-cases-data-structures]
quiz:
  question: "A viral post gets 50,000 likes/second, and each like runs `UPDATE posts SET likes = likes + 1 WHERE id = ?`. What is the main bottleneck?"
  options:
    - "The index on the `likes` column is rebuilt every time"
    - "Each query does a full table scan and drains the connection pool"
    - "The disk fills up because each like inserts a new row"
    - "Every request fights for the row lock on the same row"
  answer: 3
  why: "Every update queues on one row's lock, so throughput is stuck at a few hundred to a few thousand per second. The fix is aggregation: batch a few seconds, `INCRBY` into Redis, flush to the DB periodically."
---

## Short answer

**Don't count with `UPDATE ... SET count = count + 1`**: every request fights over the **row lock of the same row**. **Aggregate at several layers**: batch for a few seconds, `INCRBY` into Redis, then flush to the DB periodically; separate **"who liked"** (exact) from **"total likes"** (approximate).

```mermaid
flowchart TD
  L["Like event"] --> K["Kafka, keyed by postId"]
  K --> G["Consumer batches 1–5 s"]
  G -->|"INCRBY n"| R["Redis counter"]
  R -->|"periodic job"| D["DB, durable source"]
```

**3 points to say:**

1. A row lock on one row **caps throughput at a few hundred to a few thousand per second**; batching per `postId` cuts Redis commands **hundreds of times**.
2. Extremely hot keys (a viral post) are **split into N sub-counters**: write to a random shard, sum them on read.
3. **"Who liked"** must be exact (unique `(user_id, post_id)`); the **total** may lag a few seconds; count distinct viewers with **HyperLogLog**.

## 1. What does the counting architecture look like?

1. Like events go into **Kafka** (durable, partitioned by `postId`).
2. A consumer **aggregates per `postId`** over 1–5 second windows, then `INCRBY post:{id}:likes n`: hundreds of times fewer Redis commands.
3. Very hot keys (a viral post) **split into N sub-counters** `likes:{id}:0..N-1`; write to a random shard, sum on read (or cache the total for a few seconds).
4. **A periodic job writes totals to the DB** as the durable source; Redis is the serving layer.

## 2. Where does "who liked" live?

| Question | Stored in | Accuracy |
|---|---|---|
| Has this user liked it | DB with unique `(user_id, post_id)`, or a Redis Set if small | Exact, no duplicates |
| Total likes | Redis counter + DB | Approximate, seconds late |
| Distinct viewers | HyperLogLog, 12 KB per key | ~0.81% error |

## 3. Unread notifications for 10 million users?

**Don't write 10 million "unread" rows.**

- Store the broadcast notification **once**, with increasing ids.
- Each user stores only `last_read_broadcast_id`.
- Unread count = broadcasts with an id above that mark (counted on a small list, cacheable).

That's the **fan-out-on-read** model (compute when reading, don't copy when writing).

## Follow-up questions

- **Does the displayed number need to be exact?** Usually not; 5 seconds of lag is fine.
- **What if Redis loses data?** Rebuild from the DB + replay Kafka from the flushed offset; flushes must be idempotent (by offset/batch id) so retries don't double-count.
- **Trap:** "Redis `INCR` is enough at any scale." A hot key still lands on one node and one core.
