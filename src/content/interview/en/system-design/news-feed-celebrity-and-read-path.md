---
title: "News feed: what happens when a celebrity with 100 million followers posts, and how do you read a feed under 100 ms?"
level: senior
access: pro
order: 560
subtopic: classic-designs
tags: [news-feed, fan-out, redis, counters]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-fan-out-on-write-vs-read]
---

## Short answer

**No fan-out for celebrities**: their posts go only into a "recent posts by author" cache; when a follower opens the feed, the feed service **pulls posts from the celebrities they follow** and **merges them with the precomputed inbox**. The read path stays under 100 ms: inbox from Redis, celebrity posts from cache, k-way merge to 20 ids, **parallel hydration with `MGET`**, filter unfollows/blocks, never touching the main DB.

## 1. Why not push for celebrities?

- Pushing into 100 million inboxes = **100 million writes** for one post, taking many minutes and delaying everyone else's fan-out.
- Hybrid threshold: authors with **> ~10K followers** (or by fan-out speed) are marked "pull".

## 2. Read-path budget (p99 < 100 ms)

| Step | Time |
|---|---|
| `ZREVRANGE` inbox | ~2 ms |
| Recent posts from ~20 followed celebrities (pipelined) | ~5 ms |
| k-way merge, cut to 20 ids | < 1 ms |
| Hydrate posts + authors + counters (parallel `MGET`) | ~10 ms |
| Light ranking, serialisation | ~10–20 ms |

## 3. How do you handle unfollows and deletions?

- **Don't synchronously delete** hundreds of ids from the inbox.
- At hydration time, **filter out** posts by people no longer in the (cached) `following` set; a background job cleans up later.
- Deletions are **lazy** too: hydration skips posts that were deleted.

## 4. Inactive users?

```text
SET active:{uid} 1 NX EX 86400   // heartbeat on app open
```

- Fan out only to users **active in the last 30 days**.
- Returning users get their inbox rebuilt once by pull → saves most of the writes.

## 5. Like counters for a viral post (50K likes/s)?

- Each like writes `(post_id, user_id)` to **prevent duplicate likes** and emits a Kafka event.
- A counter service **batches** over a few hundred ms and does one `HINCRBY`, flushing to the DB periodically.
- For an extremely hot key, **split the counter into sub-shards** and sum on read.

## Summary

- Hybrid: push for regular users, pull for celebrities, merge at read time.
- Fully cached read path: inbox, celebrity posts, `MGET` hydration.
- Unfollows, deletions: filter lazily at read time.
- Fan out only to active users; count likes in batches.

## Follow-up questions

- **What if Redis dies?** The inbox is derived data, rebuildable by pull from the follow and post tables.
- **Do like counts need to be exact immediately?** The displayed count can lag a few seconds; "have I liked this" must be right for that user.
- **Trap:** "The feed must be perfectly consistent." Missing a post for a few seconds is fine; slow or failing is not.

::::deep[Cache stampede when a celebrity's posts expire]
The "recent posts by celebrity" cache is read by millions of followers. When the key expires, thousands of requests miss at once and all rebuild from the DB. Prevent it with **a single rebuilder lock** (`SET lock NX EX 5`; others wait or serve the stale copy) or **early refresh**: refresh the key before it expires when its TTL runs low, so it's never actually empty.
::::
