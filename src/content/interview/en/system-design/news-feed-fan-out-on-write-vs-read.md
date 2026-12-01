---
title: "What is the difference between fan-out on write and fan-out on read when designing a news feed?"
level: mid
access: free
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
---

## Short answer

**Fan-out on write** (push) inserts the post id into every follower's **inbox** at post time: very fast reads, expensive writes. **Fan-out on read** (pull) gathers posts when the feed opens: cheap writes, slow reads. Real systems use a **hybrid**.

```mermaid
flowchart TD
  P["New post"] --> Q{"Author has<br/>huge follower count?"}
  Q -->|"no"| W["Push: post id<br/>into follower inboxes"]
  Q -->|"yes, celebrity"| R["Pull: gather at read"]
  W --> F["Open feed: merge,<br/>cursor pagination"]
  R --> F
```

**3 points to say:**

1. **Push**: fast reads, O(followers) writes; **pull**: one write, expensive reads; the **hybrid** decides by follower count and activity.
2. Inboxes **store only post ids**; content is hydrated at read time.
3. Paginate with a **cursor**, not offset; fan-out runs **asynchronously through Kafka**.

## 1. How do they compare?

| | Fan-out on write | Fan-out on read |
|---|---|---|
| On posting | O(followers) writes | 1 write |
| On reading | 1 inbox read | Gather from N people, merge, sort |
| Read latency | Very low | High, grows with following count |
| Waste | Pushing to people who never open the app | Recomputing on every open |
| Fits | Regular users, read-heavy | Celebrities, inactive users |

## 2. Why does the inbox store only post ids?

- One post sits in thousands of inboxes: storing the content costs **thousands of times** the memory.
- Editing/deleting a post would touch thousands of places.
- The inbox is a Redis sorted set `feed:{user_id}` with the ~**800** latest ids (8 bytes each); reads hydrate content, author, likes with `MGET`.

## 3. Why a cursor instead of an offset?

```text
ZREVRANGEBYSCORE feed:{uid} (cursor -inf LIMIT 0 20
```

- New posts keep landing at the top: with `OFFSET 20`, page 2 shifts and users **see repeats** or **miss posts**.
- The cursor is the last post id (or score) of the previous page; **Snowflake ids** are time-ordered, so they work directly as scores.

## 4. Where does fan-out run?

Asynchronously: the post service saves the post → Kafka event → workers read followers **in batches** → write into inboxes.

## Follow-up questions

- **A celebrity with 100 million followers?** Pull for them, merged at read time (hybrid).
- **Someone scrolls past 800 posts?** Cap the inbox length; deep scrolling falls back to pull.
- **Trap:** "Pick one for the whole system." Almost every large social network uses a hybrid.

::::deep[Ranked feeds instead of chronological]
A relevance-ranked feed adds a step: gather a **candidate set** (inbox + celebrity posts, a few hundred ids), score it with a model or rules (affinity, recency, engagement), then cut the top 20. The cursor is then no longer a timestamp; systems usually keep a per-session snapshot of the scored candidates so page 2 isn't reshuffled.
::::
