---
title: "What is the difference between fan-out on write and fan-out on read when designing a news feed?"
level: mid
access: pro
order: 530
subtopic: classic-designs
tags: [classic-design, news-feed, fan-out]
posts: [thiet-ke-news-feed-threads]
related: [news-feed-celebrity-and-read-path, design-chat-system-discord]
quiz:
  question: "Users read their feed many times a day but rarely post. What does fan-out on write (push) give you, and at what cost?"
  options:
    - "Very fast feed reads, at the cost of O(followers) work per post"
    - "Very cheap posting, at the cost of gathering posts on every feed open"
    - "No cost at all, so real systems use push only"
    - "Slower reads, but the inbox can store full post content"
  answer: 0
  why: "Push inserts the post id into each follower's inbox at write time, so a read is just fetching the inbox. Cheap writes and expensive reads describe pull; for celebrities the write cost of push is so high you need a hybrid."
  wrong:
    - "That describes fan-out on read (pull): cheap writes, gathering posts at read time."
    - "Push costs one write per follower. For celebrities that is too much, so real systems use hybrid."
    - "Push makes reads faster, not slower. And the inbox usually holds post ids only, not the content."
---

## Short answer

Fan-out on write (push) inserts the post id into each follower's inbox at post time: fast reads, costly writes. Fan-out on read (pull) gathers posts when the feed opens. Large systems use both.

```mermaid
flowchart TD
  P["New post"] --> Q{"Author has<br/>huge follower count?"}
  Q -->|"no"| W["Push: post id<br/>into follower inboxes"]
  Q -->|"yes, celebrity"| R["Pull: gather at read"]
  W --> F["Open feed: merge,<br/>cursor pagination"]
  R --> F
```

**3 points to say:**

1. Push: fast reads, O(followers) writes.
2. Inboxes store only post ids.
3. Paginate with cursors.

## 1. Push writes to 5,000 inboxes for one post

An author with 5,000 followers hits post. With push, workers insert the post id into 5,000 inboxes, and each follower then opens their feed with a single inbox read. With pull, the post is written once, but someone who follows 300 people has to fetch from 300 sources and merge them every time the feed opens.

Most users read a lot and post little, so push is the default. A celebrity with 10 million followers would turn one post into 10 million writes, so that group stays on pull.

## 2. The Redis inbox stores only post ids

The inbox is a sorted set, `feed:{user_id}`, holding the latest 800 or so ids. If it held the content, the post above would have 5,000 copies, and fixing one typo would mean 5,000 updates. With ids only the original changes; the price is an extra fetch of the content by id at read time.

## 3. `OFFSET` repeats posts on page 2

While a user reads the first 20 posts, 3 new ones land on top. `OFFSET 20` counts from the start of the list again, so page 2 shows 3 posts they have already seen. If posts are deleted, some get skipped instead. A cursor is the last post id of the previous page; the next page takes posts older than that id, so nothing shifts.

## Follow-up questions

- **Where does fan-out run?** Asynchronously: posting emits a Kafka event, and workers read it and write inboxes in batches.
- **What about scrolling past 800 posts?** Switch to pull for the older part; few people scroll that far.
- **Trap:** With push for every author, one celebrity post clogs the queue, and everyone else's posts arrive late too.
