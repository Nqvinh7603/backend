---
title: "Designing a Threads-style news feed: push, pull, hybrid and celebrities"
description: "A microblogging case study for 500 million users: requirements, estimates with the arithmetic (and fixing the slides' wrong numbers), API, data model on ScyllaDB, fan-out on write versus on read, the hybrid model for celebrities, tracking active users, reaction counters, trending posts, and how to present it in 45 minutes."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [news-feed, fan-out, case-study, scylladb, redis, kafka]
---

The news feed is a classic system design question because it forces you to choose between expensive writes and expensive reads. This post walks through a full interview for a Threads-like social network: requirements, arithmetic, the hybrid push/pull model, and details like celebrities, inactive users and like counters. Read the [URL shortener](/en/posts/thiet-ke-url-shortener) post first if you want the full 45-minute presentation framework.

:::summary
- Scale: 50M DAU, 50M posts/day (~580/s), feed reads ~6K/s on average, ~30K at peak. The slides' "1 QPS normal, 5M QPS peak" is wrong.
- **Push** (fan-out on write): copy the post id into each follower's inbox. Fast reads, expensive writes, dies on a celebrity with 100M followers.
- **Pull** (fan-out on read): when the feed opens, gather posts from the outboxes of everyone you follow. Cheap writes, slow and complex reads.
- **Hybrid**: push for regular users, pull for celebrities, merge at read time. Only push to users who are still active.
- The feed stores only **ids**; content, author and counters are "hydrated" (filled in) from caches at read time.
- Like counters go through Kafka and are batched before hitting Redis, so a viral post doesn't create a hot row.
- #1 trap: designing the feed as one SQL `JOIN` of follows and posts `ORDER BY created_at`. At this scale it will never be under 100 ms.

**Picture it:** push is the postman dropping a letter into every subscriber's mailbox; pull is you walking to each newspaper office to collect the paper. Hybrid: local papers go in your mailbox, while the big paper everyone reads sits at the kiosk on the corner for you to pick up.
:::

::::sheet
### Requirements and numbers
The feed is **newest first**, served under **100 ms**, a few seconds of lag is fine. The most expensive part is **fan-out**: copying each post to every follower.

| Quantity | Estimate |
| --- | --- |
| Posts | ~580/s (50M/day) |
| Feed reads | ~6K/s, peak ~30K |
| Fan-out if push-only | ~116K writes/s |
| 5-year storage | ~730 TB, before replicas |

### Push and pull
**Push** copies the post id into every follower's inbox at write time; **pull** gathers posts from followees' outboxes at read time.

| | Push | Pull |
| --- | --- | --- |
| Reading the feed | Very fast, one inbox read | Slow, merge N outboxes |
| Posting | Costly, write every follower | Cheap, one write |
| Celebrity | 100M writes per post | No problem |

### The hybrid model
Push for regular users, **no fan-out for celebrities** (say > 100K followers), merge at read time. The feed stores only **ids**; content is hydrated from cache.

```mermaid
flowchart TD
  A["Author posts"] --> K["Kafka post-created"]
  K --> FB["Feed builder"]
  FB -->|"regular author"| IN[("Inbox in Redis")]
  FB -.->|celebrity| CC[("Celebrity post cache")]
  R["Reader opens feed"] --> FS["Feed service"]
  FS --> IN
  FS --> CC
  FS --> H["Merge 20 ids, hydrate"]
```

### Push only to active users
Fanning out to people who never open the app is waste. If only 20% of followers are active, fan-out drops 5×: 116K to 23K writes/s.

- Heartbeat on app open, deduped by `SET ... NX EX 86400`
- First one of the day emits a `user-status` event
- 7 days of silence: marked inactive
- On return: build the feed once by pull

### Counters for a viral post
A reaction is one row keyed by `(post_id, user_id)`, so nothing counts twice. Counts flow through **Kafka** and are batched before hitting Redis.

- Collect 1 s, then one `HINCRBY ... likes 37`
- 50K likes/s become a few thousand Redis commands
- Or split into N sub-keys, sum on read
- Periodically copy Redis counts down to the DB

### Remember
- Push: cheap reads, costly writes; pull is the opposite; go hybrid.
- Store ids in the feed, hydrate content and counts on read.
- Paginate with a cursor, not an offset.
- The celebrity threshold is config: measure, then tune.
### Interview points
- Celebrity with 100M followers posts? → No fan-out; followers pull at read time.
- Why cursor over offset? → New posts at the top make offsets repeat.
- Viral post, 50K likes/s? → Batch through Kafka before writing Redis.
### Common mistakes
- Building the feed with SQL `JOIN` follows to posts `ORDER BY`: never under 100 ms.
- `UPDATE ... likes = likes + 1` on a viral post: a hot row or key.
- An unbounded feed partition: forgetting a TTL or trimming.
::::

## 1. Clarify the requirements

**Key idea:** pin down five features (follow, post, notify, feed, react) and ask the question that drives the design right away: which posts do users care about most.

Features:

- B follows A.
- A publishes a post, text only.
- B is notified when A posts.
- Every user has a feed, **newest first** (reverse chronological), no ML ranking yet.
- B reacts to posts: like, comment, share; show the reaction counts.

| Question | Answer |
| --- | --- |
| How many users, how many DAU? | 500M users, 50M DAU |
| Posts per user per day? | 1 post per DAU |
| Average comments per post? | 10 |
| Which posts do users care about most? | posts from the last 7 days and trending posts |

The last one matters most: it lets you cache only 7 days and ignore old data when building a feed.

Non-functional: return the feed **under 100 ms**; new posts reach followers' feeds within seconds; scalable; highly available; **eventual consistency** is fine (B's feed lagging A's post by a few seconds is okay).

## 2. Estimate

**Key idea:** posting is light (~580/s), feed reads are 10× heavier, and the most expensive thing is fan-out: 50M posts × 200 followers = 10 billion inbox writes a day.

Extra assumptions (say them out loud): each DAU opens the feed 10 times a day, 200 followers on average, 3 KB per post (from the slides, generous for text only), 500 bytes per comment.

- **Posts**: 5 × 10⁷ / 10⁵ ≈ **500–580/s**, peak ×3 ≈ 1.7K/s.
- **Comments**: 10 × 50M = 500M/day ≈ **5.8K/s**.
- **Feed reads**: 50M × 10 = 5 × 10⁸/day ≈ **5.8K/s**, peak ×5 ≈ **30K/s**. Each read pulls 20 posts, so ~600K post reads/s at peak, which must come from cache.
- **Fan-out if you push everything**: 5 × 10⁷ × 200 = 10¹⁰ inbox writes/day ≈ **116K/s**. Pushing only to active users (say 20% of followers) brings it to ~23K/s.
- **Storage over 5 years**: a post with its comments = 3 + 10 × 0.5 = 8 KB; 8 KB × 5 × 10⁷ × 1,825 days ≈ **730 TB** (the slides round to 2,000 days and get 800 TB); ×3 replicas ≈ 2.2 PB.
- **7-day post cache**: 3 KB × 5 × 10⁷ × 7 ≈ **1 TB**, a Redis cluster of a few dozen nodes.
- **Feed cache**: 200 post ids × 8 bytes ≈ 1.6 KB per user; 50M DAU ≈ **80 GB** (Redis structure overhead can multiply that a few times).

:::pitfall[The slides' throughput doesn't match their own problem statement]{level=mid}
The slides say "normal 1 QPS, peak 5M QPS". 1 QPS is far too small for 50M DAU; 5M QPS would mean all 50M DAU refreshing every 10 seconds. Derive it yourself from DAU and feed opens as above, then apply a peak factor of 3–5. Interviewers grade how you derive the number, not whether it's exactly right.

The second line, "500 B/post", is really 500 bytes per **comment** (the formula `3 + 0.5 × 10` shows it).
:::

## 3. API and data model

**Key idea:** a feed is an ordered list of ids per user, paginated with a cursor. Every table is partitioned by exactly what you look it up by: posts by `post_id`, feeds by `user_id`, outboxes by `author_id`.

```http
POST /api/v1/posts                      { "content": "..." }           → 201 { "postId": "..." }
GET  /api/v1/feed?cursor=<postId>&limit=20                             → 200 { "items": [...], "nextCursor": "..." }
POST /api/v1/users/{id}/follow          → 204
POST /api/v1/posts/{id}/reactions       { "type": "LIKE" }             → 204
GET  /api/v1/posts/{id}/comments?cursor=...
```

The feed uses a **cursor** (the id of the last post seen), not an `offset`: new posts inserted at the top shift the offset and cause repeats (see [advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao)).

```sql
-- ScyllaDB (CQL). post_id is a Snowflake id: grows with time, so it sorts.
CREATE TABLE posts (post_id bigint PRIMARY KEY, author_id bigint, content text,
                    status text, created_at timestamp, updated_at timestamp);

CREATE TABLE user_posts (author_id bigint, post_id bigint,          -- the author's outbox
                         PRIMARY KEY (author_id, post_id)) WITH CLUSTERING ORDER BY (post_id DESC);

CREATE TABLE feed (user_id bigint, post_id bigint, author_id bigint, -- the reader's inbox
                   PRIMARY KEY (user_id, post_id)) WITH CLUSTERING ORDER BY (post_id DESC)
                   AND default_time_to_live = 2592000;              -- keep 30 days

CREATE TABLE followers (user_id bigint, follower_id bigint, PRIMARY KEY (user_id, follower_id));
CREATE TABLE following (user_id bigint, followee_id bigint, PRIMARY KEY (user_id, followee_id));
```

The slides have an `order` column in the Feed table; using a Snowflake `post_id` as the clustering key gives you the order for free. Users and subscriptions live in PostgreSQL.

:::pitfall[A feed partition that grows forever]{level=senior}
`feed` is partitioned by `user_id` and only ever appended to. After a few years, a user who follows many people has a partition of tens of MB, which reads slowly and stresses compaction. Keep a TTL (say 30 days, since users only care about 7), or trim it periodically. Likewise, a celebrity's `followers` with 100M rows is one giant partition: add a bucket, `(user_id, bucket)`.
:::

## 4. Push, pull or hybrid

**Key idea:** push moves the cost to write time so reads are cheap; pull moves it to read time so writes are cheap. Neither survives alone with both regular users and celebrities, so go hybrid.

**Push (fan-out on write).** Each user has an outbox (their own posts) and an inbox (posts from people they follow). Posting drops a letter into the outbox, then the system, like a postman, copies the post id into every follower's inbox. Reading the feed is just reading the inbox.

**Pull (fan-out on read).** No inbox. When the feed opens, fetch the list of people you follow, read the latest posts from each one's outbox, merge and sort.

| | Push | Pull |
| --- | --- | --- |
| Reading the feed | very fast, one inbox read | slow: N outbox reads, then merge |
| Publishing | expensive: write to every follower's inbox | cheap: one write |
| Celebrity with 100M followers | 100M writes for one post, minutes of delay | no problem |
| Inactive users | wasted work and space for people who never read | costs nothing |
| Unfollow | old posts must be cleaned from the inbox | correct by construction |
| Following topics (tech, travel) | fan-out by topic too | easy to add sources |

The slides conclude "pick pull because it scales", then the final design is hybrid. I'd say it plainly: **go hybrid**, because pure pull can't hit 100 ms for someone following 500 people.

```mermaid
flowchart LR
  A[Author posts] --> PS[Post service]
  PS --> PDB[(posts, user_posts)]
  PS --> K[Kafka: post-created]
  K --> FB[Feed builder]
  FB -->|regular author, active followers| IN[(Inbox: Redis + feed table)]
  FB -.->|celebrity| X[No fan-out, only cache recent posts]
  R[Reader opens feed] --> FS[Feed service]
  FS --> IN
  FS -->|pull new posts from followed celebrities| CC[(Recent celebrity posts cache)]
  FS --> H[Hydrate: content, author, counters]
```

### The write path: the feed builder

1. The post service stores the post, writes `user_posts`, and publishes a `post-created` event to Kafka.
2. The feed builder consumes it and asks the relationship service: is the author regular or a celebrity (say > 100K followers)?
3. Regular: page through followers 1,000 at a time, keep only active ones, write the post id into their inboxes (Redis `LPUSH` + `LTRIM` to keep 200 entries, plus the `feed` table).
4. Celebrity: no fan-out. Just push the post into the "recent celebrity posts" cache.

### The read path: merge and hydrate

1. Read the precomputed inbox (the 200 newest ids) from Redis.
2. Fetch the celebrities you follow (usually few, a few dozen) and read their latest posts from cache.
3. Merge the sorted lists (k-way merge) and take the first 20 ids after the cursor.
4. **Hydrate**: `MGET` post content, author info and counters from cache; drop deleted posts and authors you've unfollowed.

The 100 ms budget: inbox read ~2 ms, celebrity posts ~5 ms, parallel hydration ~10 ms. Plenty left for network and serialisation.

:::tradeoff[Where to put the celebrity threshold]{level=senior}
A low threshold (10K followers): less fan-out, but the read path merges more sources and gets slower. A high one (1M): fast reads, but every post from someone with 900K followers is still 900K writes.

In practice: pick the threshold so fanning out one post stays under your delay target (for example 5 seconds at 100K writes/s ⇒ ~500K followers), and measure how many celebrities an average user follows. The threshold is configuration, not a constant.
:::

::::deep[Write path details: paging followers, idempotency and priority]
- **Splitting work**: a `post-created` event from an author with 50K followers spawns 50 sub-tasks (1,000 followers each) on a `fanout-tasks` topic. Many workers run in parallel; if one dies, Kafka hands its task to another.
- **Idempotency**: inbox writes are keyed by `(user_id, post_id)`, so redelivery doesn't duplicate. With a Redis list, check a side set first, or use a ZSET with score = post_id (ZADD is naturally idempotent).
- **Priority**: fan out to online users first (from presence), then offline but still "active" users.
- **Backpressure**: when workers fall behind (Kafka lag grows), feeds get slower but nothing is lost; track lag as an SLO, "a post appears in feeds within 5 seconds".
- **Unfollow**: don't clean inboxes right away. During hydration, drop posts from people no longer followed using the cached `following` set. A background job cleans up later.
- **Deleting a post**: flip `status`; hydration drops anything not `ACTIVE`. No need to touch 10 million inboxes.
::::

## 5. Tracking active users

**Key idea:** fanning out to people who never open the app is waste. Mark users "active" with a heartbeat when they open the app, rate-limit it with Redis, and let a segmentation service flip their status after 7 silent days.

- **Heartbeat** = opening the app or refreshing the feed. What "active" means is a business decision (logged in within 7 days, for example).
- **Too many hits**: 50M DAU × dozens of times a day. Gate it with `SET user:active:{id} <ts> NX EX 86400`: only the first hit of the day goes further, the rest stop at Redis.
- **The first hit of the day** emits an event to a `user-status` topic; the **segmentation service** updates the active set. After 7 days without an event the user becomes "inactive" (this is the [liveness and timing wheel](/en/posts/he-thong-liveness-timing-wheel-va-disruptor) problem at a daily scale).
- **A user returning after a long break** has an empty inbox. Build the first feed by pulling, write it into the inbox, then they receive pushes as normal.

:::tradeoff[Tracking active users: big savings, more complexity]{level=mid}
If only 20% of followers are active, fan-out drops 5× (116K → 23K writes/s) and the Redis inboxes shrink accordingly. The price: a liveness service, a topic, a segmentation service, and a "cold start" path where returning users go through one slower pull. Worth it at this scale; not for a small app.
:::

## 6. Reactions, counters, notifications and trending

**Key idea:** a reaction is stored as one row keyed by `(post_id, user_id)` so it can't be counted twice, while the displayed count flows through Kafka and is batched before being added to Redis.

- **Writing a reaction**: table `reactions (post_id, user_id, type)`: liking twice is still one row. Publish an event to a `reactions` topic.
- **The counter service** batches events for 1 second or 10 events, then does one `HINCRBY post:counters:{id} likes 37`. A viral post with 50K likes/s turns into a few thousand Redis commands.
- **Periodically** copy counters from Redis to the DB. A displayed count that lags by a few seconds or a few units is fine.
- **Notifications**: the notification service consumes `post-created`. For celebrities, send in rate-limited batches, prioritising users who turned on notifications for that author.
- **Trending**: a streaming job scores engagement with time decay, for example `(likes + 2·comments + 3·shares) / (age_hours + 2)^1.5`, and keeps the top-k in a ZSET. A rule engine or an ML model tags topics (tech, business, health) for per-topic trending.

:::pitfall[UPDATE posts SET likes = likes + 1 for a viral post]{level=senior}
Every like is a write to the same row: in a relational database that's lock contention on one row, in Redis it's a hot key on one node. 50K likes/s will queue up or choke that node.

The fix: batch in the counter service (as above), or split the counter into N sub-keys `likes:{id}:{0..15}` and sum them on read. Never count with `COUNT(*)` on the reactions table at read time.
:::

## 7. The overall design

**Key idea:** each service owns its data and they talk asynchronously through Kafka. The feed builder is the heart of the write path; the feed service is the heart of the read path.

```mermaid
flowchart TB
  C[Client] --> GW[API gateway]
  GW --> PS[Post service]
  GW --> FS[Feed service]
  GW --> RS[Reaction service]
  GW --> REL[Relationship service]
  GW --> LV[Liveness service]
  PS --> KP[Kafka: post-created]
  KP --> FB[Feed builder]
  KP --> NS[Notification service]
  FB --> FD[(Feed: Redis + ScyllaDB)]
  FS --> FD
  RS --> KR[Kafka: reactions]
  KR --> CS[Counter service]
  CS --> RC[(Redis counters)]
  LV --> KU[Kafka: user-status]
  KU --> SG[Segmentation service]
  FB --> SG
  FB --> REL
```

On where to store follow relationships: the slides use a graph database (Neo4j). For the feed you only need one hop, "who follows A" and "whom does A follow", so two adjacency tables (`followers`, `following`) on ScyllaDB are enough and scale more easily. A graph DB earns its place for multi-hop "friends of friends" recommendations.

::::deep[Failure scenarios and how the system reacts]
| Incident | Impact | Response |
| --- | --- | --- |
| Feed builder falls behind (Kafka lag) | new posts appear late | add workers, prioritise online users; feeds still readable |
| One shard of Redis inboxes is lost | users on that shard see an empty feed | rebuild from the `feed` table in ScyllaDB, or pull |
| A celebrity posts and millions open it at once | that post's key gets hot | a few seconds of in-process cache, replicate the hot key |
| Relationship service is slow | feed builder can't tell regular from celebrity | cache author classification, default to celebrity (no fan-out) when unsure |
| Counter service dies | like counts freeze | events stay in Kafka and are processed on restart; counts are eventually right |
| Duplicate notification | user gets two notifications | idempotency key on `(user_id, post_id)` with a TTL |
::::

## 8. Presenting it in 45 minutes

**Key idea:** 5 minutes of requirements, 5 of estimates, 10 of API and data model, 15 on push/pull/hybrid (the part the interviewer wants to hear), 7 on failures and scaling, 3 to recap.

1. **0–5**: requirements. Ask early "which posts do users care about" and "is the feed chronological or ranked".
2. **5–10**: estimates. State the 116K writes/s fan-out figure: it's the reason the whole problem exists.
3. **10–20**: API (cursor), tables `posts`, `user_posts`, `feed`, `followers`.
4. **20–35**: draw push, raise the celebrity problem; draw pull, raise latency; settle on hybrid, the write path and read path, active users.
5. **35–42**: counters, notifications, trending, incidents.
6. **42–45**: the three main decisions: hybrid fan-out, feeds store ids and hydrate, push only to active users.

Diagramming conventions and presenting tips are in the [URL shortener](/en/posts/thiet-ke-url-shortener) post. This session's homework (designing a Discord-style chat system) has its own worked solution in [designing a chat system](/en/posts/thiet-ke-he-thong-chat-discord).

## Remember

- Can you derive feed reads, posts and fan-out per second from DAU, and point out where the slides are wrong?
- Can you compare push and pull on six criteria and explain why you'd go hybrid?
- Can you draw the hybrid write path (feed builder) and read path (merge, hydrate)?
- Do you know how to track active users without overloading the system?
- Do you know how to count likes on a viral post without a hot row or hot key?

## Interview questions

### Mid

:::interview[What's the difference between fan-out on write and fan-out on read?]{level=mid}
**On write (push): publishing copies the post id into every follower's inbox, so reading is very fast. On read (pull): opening the feed gathers posts from everyone you follow, so writes are cheap but reads are slow.**

Push breaks on celebrities and inactive users; pull breaks on latency when you follow many people. In practice you go hybrid.
:::

:::interview[Why does the feed store only post ids instead of the whole post?]{level=mid}
**Because one post sits in thousands of inboxes: storing content multiplies memory by thousands, and every edit or delete would have to update thousands of places.**

Store the id (8 bytes) and hydrate content, author and counters from cache with one `MGET` at read time. Deleted posts are filtered during hydration.
:::

:::interview[Why paginate the feed with a cursor rather than an offset?]{level=mid}
**Because new posts keep landing at the top: with an offset, page 2 shifts and users see posts again or miss some.**

The cursor is the last post id returned; the next page takes ids smaller than it. With Snowflake post ids, that's time order.
:::

### Senior

:::interview[A celebrity with 100 million followers posts. What does your system do?]{level=senior}
**No fan-out. The post only goes into the "recent celebrity posts" cache; when a follower opens their feed, the feed service pulls it and merges it with their inbox.**

Notifications go out in rate-limited batches. That post's key will be very hot, so add an in-process cache and replicate the key.
:::

:::interview[Design the feed read path to stay under 100 ms.]{level=senior}
**Read the precomputed inbox from Redis, read new posts from followed celebrities from cache, k-way merge to 20 ids, then hydrate in parallel with `MGET`.**

No database read on the hot path. If the inbox is empty (a returning user), build it once by pulling and store it.
:::

:::interview[A user unfollows A. What happens to A's posts in their inbox?]{level=senior}
**Don't delete them immediately; during hydration, drop posts from authors no longer in the (cached) `following` set, and let a background job clean the inbox later.**

Synchronous deletes across inboxes are unnecessary writes; filtering on read is cheap because the following set is already cached.
:::

:::interview[How do you cut fan-out cost for hundreds of millions of inactive users?]{level=senior}
**Track active users with a heartbeat on app open (gated by `SET NX EX` once a day), push only to active ones, and build the feed by pulling once for anyone returning after a long break.**

Fan-out shrinks by the share of active users; the price is a liveness service, a segmentation service and a cold-start path.
:::

:::interview[Like counters for a viral post getting 50K likes per second: how do you design them?]{level=senior}
**Each like writes one `(post_id, user_id)` row so it can't be duplicated and emits an event to Kafka; a counter service batches them into one `HINCRBY`, and periodically copies counts to the DB.**

No direct `UPDATE ... SET likes = likes + 1` (hot row), no `COUNT(*)` on read. You can also split the counter into several sub-keys.
:::

## Useful phrases for interviews

- "Before drawing anything, which posts do users actually care about?"
- "The real cost here is fan-out: ten billion inbox writes a day if we push everything."
- "Push makes reads cheap and writes expensive; pull is the opposite."
- "I'd go hybrid: push for regular users, pull for celebrities, and merge at read time."
- "The feed only stores ids; we hydrate them from the post cache."
- "We only fan out to users who've been active in the last seven days."
- "A returning user has a cold start, so we build their first feed by pulling."
- "I'd use cursor-based pagination so new posts don't cause duplicates."
- "Like counts are batched before they hit Redis, so a viral post doesn't create a hot key."
- "A few seconds of delay in the feed is acceptable, so eventual consistency is fine."

---

Notes based on the System Design course (Ronin Engineer), rewritten in my own words.
