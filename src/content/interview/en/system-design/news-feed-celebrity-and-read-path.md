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

Don't fan out a celebrity's post: it only goes into the author's own cache. When a feed opens, the service fetches those posts and merges them with the reader's precomputed inbox, all from cache, which keeps it under 100 ms.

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
3. Unfollows and deletes: filter on read.

## 1. Fan-out on write needs 100 million writes for one post

For a normal user, a worker writes the new post's id into each follower's inbox. With 100 million followers, at 10,000 inboxes per second, that takes 10,000 seconds, close to 2 hours 50 minutes, and everyone else's posts wait behind it.

So authors above about 10K followers are flagged "pull": their post is written once, into their own cache.

## 2. Reading a feed uses about 18 ms of the 100 ms budget

| Step | Time |
|---|---|
| Read Redis inbox | ~2 ms |
| New posts from ~20 followed celebrities | ~5 ms |
| Merge, cut to 20 ids | < 1 ms |
| Fetch content with parallel `MGET` | ~10 ms |

These are estimates; the rest of the budget covers the network and slow calls at p99. Querying the main DB on every feed open makes it hard to stay under 100 ms at high load.

## 3. Filter unfollowed authors and skip inactive users

After an unfollow, old post ids are still in the inbox. Removing them right away is costly, so the service filters them on read and a background job cleans up later. Deleted posts are handled the same way.

Fan-out also runs only for users active in the last 30 days. When someone returns after a long break, their inbox is rebuilt by pulling from the authors they follow.

## Follow-up questions

- **What if Redis dies?** Inboxes are derived data, rebuildable from the follow and post tables.
- **How do you count 50K likes/s on a viral post?** Add them up in Redis and write to the DB in batches.
- **Trap:** Insist on a perfectly consistent feed and every read waits on the main DB. A feed that misses one post for a few seconds is acceptable; a slow one isn't.
