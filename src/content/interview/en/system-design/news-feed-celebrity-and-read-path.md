---
title: "News feed: what happens when a celebrity with 100 million followers posts, and how do you read a feed under 100 ms?"
level: senior
access: pro
order: 560
subtopic: classic-designs
tags: [news-feed, fan-out, redis, counters]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-fan-out-on-write-vs-read, redis-counters-at-scale]
quiz:
  question: "A celebrity with 100 million followers posts. How does the hybrid design handle this post?"
  options:
    - "Fan out on write into all 100 million followers' inboxes"
    - "Drop celebrity posts from feeds because they are too costly"
    - "Write it to the main DB and query the DB on every feed open"
    - "No fan-out; pull from author cache on read, merge with inbox"
  answer: 3
  why: "Fanning out 100 million writes for one post jams the queue for hours, so celebrities are pulled from a recent-posts cache of the author. Querying the main DB on every read cannot stay under 100 ms."
---

## Short answer

**No fan-out for celebrities**: their posts go only into a "recent posts by author" cache; when a follower opens the feed, the feed service **pulls the celebrities' posts** and **merges them with the precomputed inbox**, all from cache, under 100 ms.

```mermaid
flowchart TD
  R["Open feed"] --> I["Precomputed inbox<br/>Redis"]
  R --> C["Celebrity posts<br/>from cache"]
  I --> M["k-way merge,<br/>take 20 ids"]
  C --> M
  M --> H["Parallel MGET hydrate"]
  H --> F["Filter unfollows, blocks"]
```

**3 points to say:**

1. **Hybrid**: push for regular users, **pull for celebrities**, merge at read time; fan out only to **active users**.
2. Read path **p99 under 100 ms**: Redis inbox, celebrity posts from cache, **parallel `MGET` hydration**, never touching the primary DB.
3. Unfollows and deletes: **filter lazily at read time**; likes on a viral post are **counted in batches**.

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

Record "who liked" to block duplicates, and **batch** the total into Redis before flushing to the DB; see [How would you design a like/view counter for millions of QPS](/en/interview/caching-redis/redis-counters-at-scale/).

## Follow-up questions

- **What if Redis dies?** The inbox is derived data, rebuildable by pull from the follow and post tables.
- **Trap:** "The feed must be perfectly consistent." Missing a post for a few seconds is fine; slow or failing is not.

::::deep[Cache stampede when a celebrity's posts expire]
The "recent posts by celebrity" cache is read by millions of followers. When the key expires, thousands of requests miss at once and all rebuild from the DB. Prevent it with **a single rebuilder lock** (`SET lock NX EX 5`; others wait or serve the stale copy) or **early refresh**: refresh the key before it expires when its TTL runs low, so it's never actually empty.
::::
