---
title: "What is the difference between fan-out on write and fan-out on read when designing a news feed?"
level: mid
access: free
order: 210
tags: [classic-design, news-feed, fan-out]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-celebrity-and-read-path, design-chat-system-discord]
---

## Short answer

Fan-out on write (push): when someone posts, the system inserts the post id into the inbox (precomputed feed) of every follower, so reading is very fast but writing is expensive for accounts with many followers. Fan-out on read (pull): the feed is assembled from followees' recent posts when opened, so writes are cheap but reads are slow and costly. Real systems use a hybrid: push for regular users, pull for celebrities. Inboxes store only post ids and paginate with a cursor.

## Deep dive

| | Fan-out on write | Fan-out on read |
|---|---|---|
| On post | O(followers) writes | 1 write |
| On read | 1 inbox read | Gather from N followees, merge, sort |
| Read latency | Very low | High, grows with following count |
| Waste | Pushing to users who never open the app | Recomputing on every open |
| Fits | Regular users, read-heavy | Celebrities, inactive users |

**Why store only post ids:** one post sits in thousands of inboxes; storing the content costs thousands of times more memory, and editing or deleting a post would mean updating thousands of places. The inbox is a Redis sorted set `feed:{user_id}` with ~800 recent ids (8 bytes each); on read, content, author and like counts are hydrated with `MGET` from the post cache.

**Why a cursor instead of offset:** new posts keep landing on top; with `OFFSET 20`, page 2 shifts, so users see posts again or miss some. The cursor is the last post id (or score) of the previous page: `ZREVRANGEBYSCORE feed:{uid} (cursor -inf LIMIT 0 20`. Snowflake ids are time-ordered, so they work directly as scores.

Fan-out runs asynchronously: the post service stores the post and emits a Kafka event; workers read the follower list in batches and write to inboxes.

## Tips & follow-ups

- Immediate follow-up: "What about a celebrity with 100 million followers?" Have the hybrid answer ready.
- Senior signal: cap the inbox length; users scrolling deeper fall back to pull.
- Ranked (non-chronological) feeds add a scoring step over the candidate set after gathering.
- **Common misconception:** pick one for the whole system. Almost every large social network uses a hybrid based on follower count and activity.
