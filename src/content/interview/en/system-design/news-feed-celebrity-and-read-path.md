---
title: "News feed: what happens when a celebrity with 100 million followers posts, and how do you read a feed under 100 ms?"
level: senior
access: max
order: 560
subtopic: classic-designs
tier: extended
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
  wrong:
    - "100 million inbox writes for one post jam the fan-out queue for hours, delaying everyone else's posts too."
    - "Celebrity posts are the most viewed content. Hybrid still shows them; it just pulls them at read time."
    - "The post is still stored in the DB, but feeds read from cache. Querying the DB on every open cannot stay under 100 ms."
---

## Short answer

**No fan-out for celebrities**: the post only goes into the author's cache; opening a feed **pulls celebrity posts** and **merges them with the precomputed inbox**, all from cache, under 100 ms.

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

1. Push for normal users, pull for celebrities.
2. The read path only touches cache.
3. Unfollows and deletes: filter lazily on read.

## 1. Why not push for celebrities?

Like a famous singer releasing a song: they don't mail a disc to every fan; fans visit the singer's page to listen.

Pushing to 100 million inboxes = **100 million writes** for one post, jamming the queue for hours. Authors with **> ~10K followers** are flagged "pull".

## 2. Read-path budget (p99 < 100 ms)

| Step | Time |
|---|---|
| Read Redis inbox | ~2 ms |
| New posts from ~20 followed celebrities | ~5 ms |
| Merge, cut to 20 ids | < 1 ms |
| Fetch content with parallel `MGET` | ~10 ms |

Querying the main DB on every feed open won't hit 100 ms.

## 3. Unfollows and inactive users?

- Unfollows, deletes: **filter at read time**, a background job cleans up.
- Only fan out to users **active in the last 30 days**; returning users get an inbox rebuilt by pull.

## Follow-up questions

- **Redis dies?** Inboxes are derived data, rebuildable from follows and posts.
- **A viral post at 50K likes/s?** Batch counters in Redis before writing to the DB.
- **Trap:** "The feed must be perfectly consistent." Missing a post for seconds is fine; slow or failing isn't.
