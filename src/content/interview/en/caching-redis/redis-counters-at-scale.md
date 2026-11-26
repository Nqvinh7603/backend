---
title: "How would you design a like/view counter for millions of QPS?"
level: senior
access: pro
order: 160
tags: [counter, system-design, write-back]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-write-strategies, redis-latency-hot-key-big-key, redis-use-cases-data-structures]
---

## Short answer

Do not count with `UPDATE ... SET count = count + 1` in the DB: every request fights for the row lock on the same row, capping throughput at a few hundred to a few thousand per second. Aggregate in layers instead: accumulate in app memory for a few hundred ms, `INCRBY` into Redis (sharding hot keys), then flush to the DB periodically. Separate "who liked" (must be exact, deduplicated) from "total likes" (can be approximate and a few seconds behind).

## Deep dive

### Architecture

1. Like events go into Kafka (durable, partitioned by `postId`).
2. A consumer aggregates per `postId` over a 1–5 second window and does `INCRBY post:{id}:likes n`, cutting Redis commands by hundreds of times.
3. A very hot key (viral post) is split into N sub-counters `likes:{id}:0..N-1`; writes go to a random shard, reads sum them (or cache the sum for a few seconds).
4. A periodic job writes totals to the DB as the durable source; Redis is the serving layer.

### Uniqueness

"Has this user liked it" lives in the DB with a unique `(user_id, post_id)`, or in a per-post Redis Set if small. Views usually do not need to be exact: HyperLogLog counts unique viewers in 12 KB per key with about 0.81% error.

### Unread broadcast count for 10 million users

Do not write 10 million "unread" rows. Store each broadcast once with an increasing id; each user stores only `last_read_broadcast_id`. Unread = number of broadcasts with a higher id (counted over a small, cacheable list). This is fan-out-on-read.

## Tips & follow-ups

- Ask back: must the displayed number be exact? Usually not; 5 seconds of lag is fine.
- Follow-up: what if Redis loses data? Rebuild from the DB plus replay Kafka from the flushed offset.
- Senior point: flushes must be idempotent (keyed by offset/batch id) so retries do not double count.
- **Common misconception:** Redis `INCR` is enough at any scale. One hot key still lands on one node and one core.
