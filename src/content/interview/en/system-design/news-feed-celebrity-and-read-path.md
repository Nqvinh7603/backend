---
title: "News feed: what happens when a celebrity with 100 million followers posts, and how do you read a feed under 100 ms?"
level: senior
access: pro
order: 220
tags: [news-feed, fan-out, redis, counters]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-fan-out-on-write-vs-read]
---

## Short answer

Don't fan out for celebrities: the post goes only into a "recent posts by author" cache, and when a follower opens the feed, the feed service pulls posts from the celebrities they follow and merges them with the precomputed inbox. Reading under 100 ms: read the inbox from Redis, read celebrities' recent posts from cache, k-way merge to 20 ids, hydrate in parallel with `MGET`, filter out unfollowed or blocked authors — all without touching the primary database.

## Deep dive

**Hybrid threshold:** authors with > ~10K followers (or by fan-out rate) are flagged "pull". Pushing to 100 million inboxes is 100 million writes per post, takes minutes and delays everyone else's fan-out.

**Read path budget (p99 < 100 ms):**

| Step | Time |
|---|---|
| `ZREVRANGE` inbox | ~2 ms |
| Fetch recent posts of ~20 followed celebrities (pipelined) | ~5 ms |
| K-way merge, cut to 20 ids | < 1 ms |
| Hydrate posts + authors + counters (parallel `MGET`) | ~10 ms |
| Light ranking, serialisation | ~10–20 ms |

**Unfollow:** don't synchronously delete hundreds of ids from the inbox. During hydration, filter out posts by authors no longer in the cached `following` set; a background job cleans the inbox later. Deleted posts are handled lazily too: hydration skips them.

**Inactive users:** hundreds of millions of accounts never open the app. Record a heartbeat on app open (`SET active:{uid} 1 NX EX 86400`) and fan out only to users active in the last 30 days; returning users get their inbox rebuilt once via pull. This saves most writes.

**Like counter for a viral post (50K likes/s):** each like writes a `(post_id, user_id)` row to prevent duplicates and emits a Kafka event; a counter service batches for a few hundred ms and does one `HINCRBY`, flushing to the DB periodically. For extremely hot keys, split the counter into sub-shards and sum on read.

## Tips & follow-ups

- Senior signal: the displayed like count may lag a few seconds; "have I liked this" must be correct for that user.
- Follow-up: "What if Redis dies?" The inbox is derived data, rebuildable from follows + posts via pull.
- Mention cache stampede when a celebrity's post cache expires: a lock so one caller rebuilds, or early refresh.
- **Common misconception:** the feed must be perfectly consistent. Missing a post for a few seconds is fine; slowness or errors are not.
