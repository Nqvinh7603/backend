---
title: "How would you design a like/view counter for millions of QPS?"
level: senior
access: pro
order: 460
subtopic: redis-patterns
tags: [counter, system-design, write-back]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-write-strategies, redis-latency-hot-key-big-key, redis-use-cases-data-structures]
---

## Short answer

**Don't count with `UPDATE ... SET count = count + 1`** in the DB: every request fights for **the same row lock**, capping throughput at a few hundred to a few thousand per second. **Aggregate in tiers**: sum in memory for a few hundred ms, `INCRBY` into Redis (sharding hot keys), then flush to the DB periodically. Separate **"who liked"** (must be exact) from **"total likes"** (may be approximate and a few seconds late).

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

## Summary

- Don't count with a DB row lock.
- Kafka → windowed aggregation → `INCRBY` → flush to the DB.
- Hot keys: split into sub-counters.
- Separate "who did it" (exact) from "totals" (approximate).
- Broadcasts: store a read mark, don't write N rows.

## Follow-up questions

- **Does the displayed number need to be exact?** Usually not; 5 seconds of lag is fine.
- **What if Redis loses data?** Rebuild from the DB + replay Kafka from the flushed offset; flushes must be idempotent (by offset/batch id) so retries don't double-count.
- **Trap:** "Redis `INCR` is enough at any scale." A hot key still lands on one node and one core.
