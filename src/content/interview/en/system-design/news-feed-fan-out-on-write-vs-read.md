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

**Fan-out on write** (push) inserts the post id into each follower's **inbox** at post time: very fast reads, costly writes. **Fan-out on read** (pull) gathers posts when the feed opens: cheap writes, slow reads. Real systems use a **hybrid**.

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

## 1. How do the two compare?

Like newspapers: push is home delivery every morning; pull is everyone going to the newsstand to collect them.

| | Fan-out on write | Fan-out on read |
|---|---|---|
| On post | O(followers) writes | 1 write |
| On read | 1 inbox read | Gather from N people, merge |
| Fits | Normal users, read-heavy | Celebrities |

## 2. Why do inboxes store only post ids?

One post sits in thousands of inboxes: storing content costs **a thousand times** more, and editing means updating a thousand places. The inbox is a Redis sorted set `feed:{user_id}` of ~800 ids; content is fetched at read time.

## 3. Why cursors instead of offsets?

New posts keep landing on top: with `OFFSET 20`, page 2 shifts and users **see repeats** or **miss** posts. The cursor is the last post id of the previous page.

## Follow-up questions

- **Where does fan-out run?** Asynchronously: Kafka event → workers write inboxes in batches.
- **Scrolling past 800 posts?** Fall back to pull.
- **Trap:** "Pick one for the whole system." Nearly every large social network uses a hybrid.
