---
title: "Designing a Threads-style news feed: push, pull, hybrid and celebrities"
description: "A microblogging case study for 500 million users: requirements, estimates with the arithmetic (and the wrong numbers you often see), API, data model on ScyllaDB, fan-out on write versus on read, the hybrid model for celebrities, tracking active users, reaction counters, trending posts, and how to present it in 45 minutes."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [news-feed, fan-out, case-study, scylladb, redis, kafka]
---

The news feed is a classic system design question because it forces you to choose between expensive writes and expensive reads. This post walks through a full interview for a Threads-like social network; the full 45-minute presentation framework is in the [URL shortener](/en/posts/thiet-ke-url-shortener) post.

:::summary
- Scale: 50M DAU, 50M posts/day (~580/s), feed reads ~6K/s, ~30K at peak; "1 QPS normal, 5M QPS peak" is wrong.
- **Push** (fan-out on write): copy the post id into each follower's inbox; fast reads, expensive writes, dies on celebrities.
- **Pull** (fan-out on read): gather posts from followees' outboxes when the feed opens; cheap writes, slow reads.
- **Hybrid**: push for regular users, pull for celebrities, merge at read time; only push to active users.
- The feed stores only **ids**; content, author and counters are "hydrated" from caches at read time.
- Like counters go through Kafka and are batched before hitting Redis.
- #1 trap: the feed as one SQL `JOIN` of follows and posts `ORDER BY created_at`; at this scale it never gets under 100 ms.

**Picture it:** push is the postman filling every mailbox; pull is walking to each newspaper office. Hybrid: local papers go in your mailbox, the big paper everyone reads sits at the corner kiosk.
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

**Key idea:** pin down five features and ask the question that drives the design right away: which posts do users care about most.

| Question | Answer |
| --- | --- |
| How many users, how many DAU? | 500M users, 50M DAU |
| Posts per user per day? | 1 post per DAU |
| Average comments per post? | 10 |
| Which posts do users care about most? | posts from the last 7 days and trending posts |

The last one matters most: you only need to cache 7 days. Non-functional: feed **under 100 ms**, new posts reach followers within seconds, **eventual consistency** is fine.

::::deep[More on requirements]
- Features: B follows A; A publishes text-only posts; B is notified; the feed is **newest first** (no ML ranking yet); like, comment, share with reaction counts.
- The feed is reverse chronological. The "7 days" answer lets you ignore old data when building a feed.
- Also non-functional: scalable, highly available. Eventual consistency means B's feed lagging A's post by a few seconds is okay.
::::

## 2. Estimate

**Key idea:** posting is light, feed reads are 10× heavier, and the most expensive thing is fan-out: 10 billion inbox writes a day.

| Quantity | Math | Result |
| --- | --- | --- |
| Posts | 5 × 10⁷ / 10⁵ | **500–580/s**, peak ×3 ≈ 1.7K/s |
| Comments | 10 × 50M = 500M/day | **5.8K/s** |
| Feed reads | 50M × 10 = 5 × 10⁸/day | **5.8K/s**, peak ×5 ≈ **30K/s** |
| Fan-out, push everything | 5 × 10⁷ × 200 = 10¹⁰/day | **116K/s**; active users only (20%) ~23K/s |
| Storage, 5 years | 8 KB × 5 × 10⁷ × 1,825 days | **730 TB**; ×3 replicas ≈ 2.2 PB |
| 7-day post cache | 3 KB × 5 × 10⁷ × 7 | **1 TB** |
| Feed cache | 200 ids × 8 bytes ≈ 1.6 KB × 50M DAU | **80 GB** |

:::pitfall[A common throughput estimate doesn't match the problem statement]{level=mid}
"Normal 1 QPS, peak 5M QPS": 1 QPS is far too small for 50M DAU; 5M QPS means all 50M DAU refreshing every 10 seconds. Derive it from DAU, then apply a peak factor of 3–5.
:::

::::deep[Assumptions and notes on the math]
- Assumptions (say them out loud): each DAU opens the feed 10 times a day, 200 followers on average, 3 KB per post (generous for text only), 500 bytes per comment.
- Each read pulls 20 posts, so ~600K post reads/s at peak, which must come from cache.
- A post with its comments = 3 + 10 × 0.5 = 8 KB; rounding to 2,000 days gives 800 TB.
- The 7-day post cache is a Redis cluster of a few dozen nodes. Redis structure overhead can multiply the feed cache a few times.
- Interviewers grade how you derive the number, not whether it's exactly right. The accompanying "500 B/post" is really 500 bytes per **comment** (the formula `3 + 0.5 × 10` shows it).
::::

## 3. API and data model

**Key idea:** a feed is an ordered list of ids per user, paginated with a cursor; each table is partitioned by exactly what you look it up by.

```http
POST /api/v1/posts                      { "content": "..." }           → 201 { "postId": "..." }
GET  /api/v1/feed?cursor=<postId>&limit=20                             → 200 { "items": [...], "nextCursor": "..." }
POST /api/v1/users/{id}/follow          → 204
POST /api/v1/posts/{id}/reactions       { "type": "LIKE" }             → 204
GET  /api/v1/posts/{id}/comments?cursor=...
```

The feed uses a **cursor** (the last post id seen), not `offset`: new posts inserted at the top shift the `offset` and repeat posts ([advanced REST API](/en/posts/thiet-ke-rest-api-nang-cao)).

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

:::pitfall[A feed partition that grows forever]{level=senior}
`feed` by `user_id` is append-only: after a few years it's tens of MB. Keep a TTL (say 30 days) or trim periodically; a celebrity's `followers` with 100M rows needs a bucket, `(user_id, bucket)`.
:::

::::deep[Data model notes]
- Partitioning: posts by `post_id`, feeds by `user_id`, outboxes by `author_id`.
- A common design adds an `order` column to the Feed table; a Snowflake `post_id` as the clustering key gives the order for free. Users and subscriptions live in PostgreSQL.
- A big feed partition reads slowly and stresses compaction. The TTL is 30 days because users only care about 7.
::::

## 4. Push, pull or hybrid

**Key idea:** push moves the cost to write time, pull to read time; neither survives alone with both regular users and celebrities.

| | Push | Pull |
| --- | --- | --- |
| Reading the feed | very fast, one inbox read | slow: N outbox reads, then merge |
| Publishing | expensive: write to every follower's inbox | cheap: one write |
| Celebrity with 100M followers | 100M writes for one post, minutes of delay | no problem |
| Inactive users | wasted work and space for people who never read | costs nothing |
| Unfollow | old posts must be cleaned from the inbox | correct by construction |
| Following topics (tech, travel) | fan-out by topic too | easy to add sources |

**Go hybrid**: pure pull can't hit 100 ms for someone following 500 people.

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

| Step | Write path (feed builder) | Read path (feed service) |
| --- | --- | --- |
| 1 | Store the post, write `user_posts`, publish `post-created` | Read the 200-id inbox from Redis |
| 2 | Ask the relationship service: regular or celebrity (> 100K followers)? | Read followed celebrities' new posts from cache |
| 3 | Regular: page followers 1,000 at a time, keep active ones, `LPUSH` + `LTRIM` 200 + the `feed` table | k-way merge, take 20 ids after the cursor |
| 4 | Celebrity: no fan-out, only cache recent posts | **Hydrate** with `MGET`, drop deleted or unfollowed |

The 100 ms budget: inbox ~2 ms, celebrity posts ~5 ms, parallel hydration ~10 ms.

:::tradeoff[Where to put the celebrity threshold]{level=senior}
Low (10K): less fan-out, reads merge more sources. High (1M): fast reads, but someone with 900K followers is still 900K writes per post. Keep one post's fan-out under your delay target (5 seconds at 100K writes/s ⇒ ~500K followers); the threshold is configuration.
:::

::::deep[Write path details: paging followers, idempotency and priority]
- **Push and pull**: each user has an outbox (their posts) and an inbox (posts from people they follow); push copies the post id into every follower's inbox, and reading is just reading the inbox. Pull has no inbox: fetch the followee list, read each outbox, merge and sort.
- A common answer concludes "pick pull because it scales", then the final design is hybrid.
- Users usually follow few celebrities, a few dozen. Hydration fills in post content, author info and counters from cache. The 100 ms budget leaves plenty for network and serialisation.
- Threshold: also measure how many celebrities an average user follows; it's not a constant.
- **Splitting work**: a `post-created` event from an author with 50K followers spawns 50 sub-tasks (1,000 followers each) on a `fanout-tasks` topic. Many workers run in parallel; if one dies, Kafka hands its task to another.
- **Idempotency**: inbox writes are keyed by `(user_id, post_id)`, so redelivery doesn't duplicate. With a Redis list, check a side set first, or use a ZSET with score = post_id (ZADD is naturally idempotent).
- **Priority**: fan out to online users first (from presence), then offline but still "active" users.
- **Backpressure**: when workers fall behind (Kafka lag grows), feeds get slower but nothing is lost; track lag as an SLO, "a post appears in feeds within 5 seconds".
- **Unfollow**: don't clean inboxes right away. During hydration, drop posts from people no longer followed using the cached `following` set. A background job cleans up later.
- **Deleting a post**: flip `status`; hydration drops anything not `ACTIVE`. No need to touch 10 million inboxes.
::::

## 5. Tracking active users

**Key idea:** fanning out to people who never open the app is waste; mark "active" with a heartbeat, gate it with Redis, flip status after 7 silent days.

| Step | How |
| --- | --- |
| Gate extra hits | `SET user:active:{id} <ts> NX EX 86400`: only the first hit of the day goes further |
| First hit of the day | Emit to `user-status`; the **segmentation service** updates the active set, 7 silent days means "inactive" |
| A returning user | Empty inbox: build the feed by pulling once, write it into the inbox |

:::tradeoff[Tracking active users: big savings, more complexity]{level=mid}
With 20% of followers active, fan-out drops 5× (116K → 23K writes/s). The price: a liveness service, a topic, a segmentation service, one slower cold-start pull. Worth it at this scale, not for a small app.
:::

::::deep[More on active users]
- The heartbeat is opening the app or refreshing the feed. What "active" means is a business decision (say logged in within 7 days).
- 50M DAU × dozens of hits a day: everything after the first stops at Redis.
- Flipping status after 7 days is the liveness and timing wheel problem at a daily scale.
- After the pulled first feed, a returning user receives pushes as normal. The Redis inboxes shrink accordingly when only active users get pushes.
::::

## 6. Reactions, counters, notifications and trending

**Key idea:** a reaction is one row keyed by `(post_id, user_id)` so it can't be counted twice; the count flows through Kafka and is batched before reaching Redis.

| Job | How |
| --- | --- |
| Writing a reaction | `reactions (post_id, user_id, type)`, publish to a `reactions` topic |
| Counter service | Batch 1 second or 10 events, then one `HINCRBY post:counters:{id} likes 37` |
| Notifications | Consume `post-created`; for celebrities, rate-limited batches |
| Trending | `(likes + 2·comments + 3·shares) / (age_hours + 2)^1.5`, top-k in a ZSET |

:::pitfall[UPDATE posts SET likes = likes + 1 for a viral post]{level=senior}
Every like writes the same row: lock contention in the DB, a hot key in Redis; 50K likes/s will choke. Batch, or split into `likes:{id}:{0..15}` and sum on read; never `COUNT(*)` at read time.
:::

::::deep[More on counters and trending]
- Liking twice is still one row. A viral post with 50K likes/s turns into a few thousand Redis commands.
- Periodically copy counters from Redis to the DB; a count lagging by a few seconds or a few units is fine.
- Celebrity notifications prioritise users who turned on notifications for that author.
- Trending is a streaming job scoring engagement with time decay. A rule engine or an ML model tags topics (tech, business, health) for per-topic trending.
::::

## 7. The overall design

**Key idea:** each service owns its data and they talk through Kafka; the feed builder is the heart of the write path, the feed service of the read path.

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

Follow relationships: two adjacency tables (`followers`, `following`) on ScyllaDB are enough for one hop; a graph DB (Neo4j) only earns its place for multi-hop "friends of friends" recommendations.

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

**Key idea:** 15 minutes on push/pull/hybrid, the part the interviewer most wants to hear.

| Minutes | Step |
| --- | --- |
| 0–5 | Requirements, ask "which posts do users care about" |
| 5–10 | Estimates: 116K writes/s fan-out |
| 10–20 | API (cursor), tables `posts`, `user_posts`, `feed`, `followers` |
| 20–35 | Push, pull, settle on hybrid, active users |
| 35–42 | Counters, notifications, trending, incidents |
| 42–45 | Recap the three main decisions |

::::deep[What to say in each slot]
- 0–5: also ask "is the feed chronological or ranked". The 116K writes/s fan-out figure is the reason the whole problem exists.
- 20–35: draw push, raise the celebrity problem; draw pull, raise latency; settle on hybrid, the write path and read path.
- The three decisions: hybrid fan-out, feeds store ids and hydrate, push only to active users.
- Split: 5 minutes of requirements, 5 of estimates, 10 of API and data model, 15 on push/pull/hybrid, 7 on failures and scaling, 3 to recap.
::::

The follow-up exercise has a worked solution in [designing a chat system](/en/posts/thiet-ke-he-thong-chat-discord).

## Remember

- [ ] Derive feed reads, posts and fan-out per second from DAU, and say where the often-quoted numbers go wrong.
- [ ] Compare push and pull on six criteria and explain why you'd go hybrid.
- [ ] Draw the write path (feed builder) and read path (merge, hydrate).
- [ ] Track active users without overloading the system.
- [ ] Count likes on a viral post without a hot row or hot key.
- [ ] The feed stores only ids and paginates with a cursor.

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
