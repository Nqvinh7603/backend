---
title: "Caching in system design: cache tiers, the limits of Redis, and a 1-million-QPS counter case study"
description: "Where caches sit between the client and the database, three jobs (speeding up, buffering, sharing data), the limits of one Redis in numbers, designing like/view counters for a social network at 1 million QPS, unread broadcast notification counts with read pointers, and five small problems solved with Redis data structures."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [caching, cdn, redis, counter, hyperloglog, bloom-filter]
---

> **Caching in system design** series: **1. Multi-level cache and counters** · [2. Rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis)

The posts on [cache-aside](/en/posts/cache-aside-va-invalidation) and [cache incidents](/en/posts/su-co-cache-avalanche-breakdown-penetration) cover one cache tier in front of a database. This post looks at the system level: which tiers caches live in, how much one Redis can take, and two counter case studies that come up a lot in interviews.

:::summary
- There's a cache at every tier, from the client to the database's buffers; closer to the client is cheaper but harder to invalidate.
- Three jobs: faster reads, **buffering** (not caching), and **sharing data** between instances.
- One Redis: ~50K SET/s, ~80K GET/s, keep it ≤ 32 GB per instance; beyond that, Cluster.
- Like/view counters: no `UPDATE ... SET count = count + 1`; use `HINCRBY` and flush to the DB in batches.
- Unread broadcasts: don't increment for 10 million users; each user keeps a "read up to here" pointer.
- Trap #1: single-threaded Redis makes only **one command** atomic; client read-then-write still races.

**Picture it:** the fridge at home (client), the corner shop (CDN), the district warehouse (Redis), the factory (database): the closer, the faster, but the harder to swap the goods everywhere.
:::

::::sheet
### A cache at every tier
The same data can sit in several tiers. The **closer to the client, the cheaper**, but the harder to invalidate.

```mermaid
flowchart TD
  C["Client: Cache-Control, ETag"] --> CDN["CDN: static files, hashed names"]
  CDN --> P["Reverse proxy"]
  P --> L["Local cache: Caffeine, ns"]
  L --> R["Redis: shared, ~0.5 ms"]
  R --> DB["Database: buffer pool"]
```

### Three jobs
A cache isn't only for fast reads. Each role has its own risk.

- **Speed**: read from RAM instead of disk and recomputing
- **Buffer**: holds data not yet at its destination; lose it, it's gone
- **Sharing**: instances share sessions and results
- Personal responses without `Cache-Control: private` can leak via a CDN

### How much one Redis handles
The real limit is usually the **single-threaded CPU** and value size, not RAM. Beyond it, move to Cluster.

| Metric | Reference value |
| --- | --- |
| `SET` / `GET` | ~50K / ~80K commands/s |
| Recommended RAM | ≤ 32 GB per instance |
| `maxclients` | 10,000 by default |

### Like counters for a social network
`UPDATE ... count + 1` when a viral post gets 10,000 likes/s means fighting over **one row**. Use `HINCRBY` in Redis and batch to the DB.

```mermaid
flowchart TD
  U["User likes"] --> API["Like service"]
  API -->|"INSERT unique"| DB["post_like"]
  API -->|"new row: HINCRBY"| R["Redis counters"]
  R -->|"job every 5 s, batched"| PC["post_count"]
```

### Choosing a Redis structure
Many "fast, low-memory" requirements have a **tailor-made** structure.

| Problem | Structure |
| --- | --- |
| Read-compute-write races | Lua script |
| Cancel an order after 15 min | ZSET, score = run time |
| Count unique IPs in 12 KB | HyperLogLog |
| Does this username exist? | Bloom filter |

### Remember
- Unread broadcasts: one `last_read_id` pointer per user.
- Static files with a content hash: 1-year TTL, never purge.
- Near cache: Caffeine with a few-second TTL before Redis for very hot keys.
- MySQL 8.0 removed the query cache.
### Interview points
- Cache vs buffer? → A cache is a copy; a buffer isn't delivered yet.
- Single-threaded Redis, any races? → One command is atomic; read-then-write still races.
- Counting likes at 1M QPS? → Unique in DB, `HINCRBY` in Redis, batch writes.
### Common mistakes
- Believing single-threaded Redis rules out races between clients.
- `HINCRBY` on every tap: double-clicks and retries count twice.
- Incrementing `unread` for 10 million users on every broadcast.
::::

## 1. Where caches live

**Key idea:** pick the tier by asking "how stale can this data be, and who is allowed to see it?"

| Tier | What it caches | How it's refreshed | Notes |
| --- | --- | --- | --- |
| Client (browser, app) | Responses, images, static files | `Cache-Control`, `ETag` | The server can't delete it, only wait for it to expire |
| CDN | HTML/JS/CSS, images, video | TTL, purge via API, hashed file names | Close to users, cuts origin bandwidth |
| Reverse proxy (Nginx) | Static files, public GET responses | TTL, `proxy_cache_bypass` | Absorbs requests before the app |
| Local cache in the service | Config, catalogs, small hot data | Short TTL, invalidation events | Fastest (ns), one copy per instance |
| Remote cache (Redis) | Query results, computed results, shared data | Cache-aside, TTL | Shared by all instances, costs ~0.5 ms of network |
| Database | Buffer pool, page cache | Self-managed | MySQL 8.0 removed the query cache |

:::pitfall[Caching personal responses on the CDN]{level=mid}
A user-specific response (cart, balance) without `Cache-Control: private` or `no-store` can be served by a CDN/proxy to someone else. Only cache publicly what is the same for everyone, and set `Vary` correctly (for example by `Accept-Language`).
:::

::::deep[Hashed file names and near caches]
- **File names with a content hash** (`app.3f9a1c.js`) + a 1-year TTL: new content means a new name, so you never need to purge the CDN.
- **Near cache** (local + remote): Caffeine in the JVM with a TTL of a few seconds in front of Redis, for extremely hot keys. The cost: each instance can be a few seconds stale.
::::

## 2. Three jobs and their cost

**Key idea:** a cache also works as a buffer and a place to share data, and each role has its own risks.

| Job | Example | Risk |
| --- | --- | --- |
| Speeding up | Read from RAM instead of disk and recomputation | Drifts from the source |
| Buffering | Collect counter increments, write to the DB in batches | Data **doesn't exist** anywhere else yet: lose it and it's gone |
| Sharing data | Sessions, results, a "reply pool" for request-reply over Kafka | One more shared dependency |

Redis runs commands on one thread: a slow command (`KEYS`, values of several MB) blocks every client.

:::tradeoff[A remote cache (Redis) or a replicated cache (Hazelcast) inside the service]{level=senior}
| | Remote | Replicated (read-only copy in each service) |
| --- | --- | --- |
| Gain | One shared source, large capacity, updated in one place | Extremely fast reads, works when the owning service is down |
| Cost | A network round-trip per read | Doesn't fit large or frequently updated data |
| Fits | Everything else | Small, rarely changing data (categories, product descriptions for a wishlist) |
:::

::::deep[The detailed cost of caches and replicated caches]
- Shared costs: data inconsistent with the source, RAM, and network bandwidth for big values.
- Redis Pub/Sub with a huge number of channels makes `UNSUBSCRIBE` CPU-heavy.
- A message queue is a durable buffer.
- Request-reply over Kafka: Redis is the "reply pool" so whichever instance receives the reply can hand it to the instance that's waiting.
- A replicated cache (for example Hazelcast synced from the service that owns the data) keeps data ownership clear, but it's tricky to configure in containers and service startup depends on the first sync.
::::

## 3. How much one Redis can take

**Key idea:** the real limit is usually single-threaded CPU and value size, not RAM.

| Metric (one instance, ordinary hardware) | Reference value |
| --- | --- |
| `SET` | ~50,000 commands/s |
| `GET` | ~80,000 commands/s |
| Number of keys | ~250 million in practice (2³² ≈ 4.3 billion in theory) |
| Recommended RAM | ≤ 32 GB (fork during snapshots, startup time and replica sync) |
| Connections | `maxclients` defaults to 10,000, bounded by file descriptors |

Pipelining pushes throughput to a few hundred thousand commands/s; measure with `redis-benchmark` or k6 using real payloads. Cluster splits keys into 16,384 slots ([Redis persistence, replication and Cluster](/en/posts/redis-persistence-replication-cluster)).

## 4. Case study: counters for a social network

**Key idea:** counters live in Redis, "who liked what" lives in the DB as the source of truth, synced asynchronously.

| Requirement | |
| --- | --- |
| Functional | Like, comment, share, view counts for posts; post, follower, following counts for users |
| Non-functional | Accurate (no double counting), fast, highly available, not lost on restart |
| Scale | 1 billion users, 200 million DAU, 1 million QPS: ~900K reads, ~100K writes |
| Hot data | 500 million posts from the last 30 days × 4 counters |

**The simple design:** when a viral post gets 10,000 likes/s, `UPDATE post_count SET like_count = like_count + 1 WHERE post_id = ?` means 10,000 transactions fighting over **one row**; a node manages only a few hundred TPS of this kind.

| Patch | Gain | Cost |
| --- | --- | --- |
| Batch in memory, `UPDATE ... + 37` every second | Fewer writes | The service holds state; a crash loses what wasn't written |
| A queue (Kafka) in front of the DB, a consumer batches and writes | More durable | The displayed number lags by a few seconds |

**A better answer: Redis as the counter.**

- **Accurate**: `HINCRBY post:{id} like 1` is one atomic command.
- **Fast**: a Cluster of ~15–20 masters for 1M QPS (at 50–80K commands/s), plus replicas for reads.
- **Saves RAM**: group counters into small hashes (listpack) instead of one key per counter.
- **Old posts**: move to a cold tier, or keep only in the DB and reload on demand.

```mermaid
flowchart LR
  U[User like] --> API[Like service]
  API -->|INSERT ... ON CONFLICT DO NOTHING| DB[(post_like)]
  API -->|if a new row was inserted: HINCRBY| R[(Redis counters)]
  R -->|job every 5 s, batched| DB2[(post_count)]
  F[Feed service] -->|HMGET| R
```

:::pitfall[A fast counter that counts wrong because of double likes]{level=senior}
`HINCRBY` on every tap means a double-click, a network retry or two devices count twice. Put a unique constraint on `(post_id, user_id)` in the DB and increment only when the insert creates a new row. Views needn't be exact: HyperLogLog if you need "unique viewers".
:::

::::deep[Durability, hot keys and reconciliation]
- **Durability**: Redis with AOF `everysec` (loses at most ~1 s on a crash). A periodic job reads counters that changed (posts marked "dirty" in a SET) and writes them to `post_count` in batches; if Redis loses data, reload from `post_count` and recount from `post_like` for hot posts.
- **Hot keys**: one viral post makes one slot hot. Split the counter into N sub-keys (`post:{id}:like#0..#15`), pick one at random on each write, and sum the N keys on read (or cache the total locally for a few seconds). Or batch increments in service memory for 100 ms before calling `HINCRBY`.
- **Reconciliation**: a nightly job compares `count(*)` from `post_like` with the counter for a sample of posts and fixes any drift.
- **Followers**: same model; a unique `follow(follower_id, followee_id)` table is the source of truth, and the counter lives in Redis.
- **The `post_count` table**: a `SELECT` by `post_id` is fine; only the writes choke.
- **Read estimate**: each post on the feed shows 4 numbers; writes are mostly views, fewer likes.
- **Row locks**: `UPDATE`s on the same row queue up behind each other.
- **Compact hashes**: hashes with few fields are stored as a listpack; grouping 1,000 posts into one hash (`cnt:{post_id / 1000}` with field `{post_id}:like`) cuts the per-key overhead (see Exercise 1 on the listpack threshold).
- **Cold tier**: Redis Enterprise auto-tiering (RAM + SSD) or Pika (Redis-protocol compatible, stores on disk with RocksDB).
::::

## 5. Case study: unread broadcast notification counts

**Key idea:** don't increment 10 million counters; each user stores "which notification I've read up to", and the unread count is computed on demand.

Requirement: count unread broadcasts (promotions, system announcements) on the server, accurately, for 10 million users.

| | Option 1: a counter for every user | Option 2: a pointer per user |
| --- | --- | --- |
| Write on broadcast | `INCR unread:{user}` × 10 million: ~200 s at ~50K commands/s | Add one broadcast with an increasing ID |
| Read | `GET` | `ZCOUNT broadcasts (last_read +inf`, or `latest_id − last_read_id` |
| Waste | Most users never open the app | One number per user, O(log n) per read |

::::deep[Pointer details]
- Targeted broadcasts (sent only to VIP users) need filtering by group, for example one broadcast ZSET per segment.
- The original requirement also asks for low latency; computed on the server, not the frontend.
- Option 1 still takes a few seconds with pipelining and many nodes.
- Broadcasts are stored in a ZSET or a `broadcast` table; each user stores `last_read_id`.
- Unread count = the number of broadcasts with `id > last_read_id`; `latest_id − last_read_id` only works if the IDs are contiguous.
- When the user reads them all, move the pointer. The client fetches this number when the app opens or polls it periodically.
::::

## 6. Five small problems solved with Redis

**Key idea:** spotting the right Redis structure is half the answer.

| Problem | Structure | Why |
| --- | --- | --- |
| Read-compute-write races between many clients | Lua script (or `WATCH`/`MULTI`) | Lua runs atomically, leaner than `WATCH` optimistic locking |
| Cancel an order after 15 minutes | ZSET, score = run time | A worker runs `ZRANGEBYSCORE` for due jobs ([ride auto-cancel](/en/posts/redis-cau-truc-du-lieu-thuc-te)) |
| Unique visitor IPs per day, error < 5% | HyperLogLog | 12 KB per counter, 0.81% standard error |
| Books that are both "Fiction" and "Adventure" | Bitmap | One bitmap per genre indexed by `book_id`, intersect with `BITOP AND` |
| A public "is this username taken?" API | Bloom filter | "Not present" is certain; only "present" asks the DB |

:::til[HyperLogLog counts billions of elements in just 12 KB]{level=mid}
HLL only estimates (~0.81% error) and stores no elements, so it can't answer "has this IP visited?" `PFMERGE` combines several days into a week.

How it works: hash each element and track the longest run of leading zero bits across 16,384 buckets; the longer the run, the more distinct elements have passed through.
:::

::::deep[Details of the five problems]
- A Lua script is simpler and faster than `WATCH` optimistic locking.
- A ZSET handles any kind of scheduled job; see the [ride auto-cancel case study](/en/posts/redis-cau-truc-du-lieu-thuc-te).
- HyperLogLog stays at 12 KB regardless of element count.
- Bitmaps are for tagging books by genre.
- The Bloom filter keeps probing traffic for usernames off the DB; "present" may be slightly wrong.
::::


## Exercises

### Exercise 1: Sizing Redis for counters

**Task:** 500 million hot posts, 4 counters each (like, comment, share, view). How much RAM if each counter is its own string key? What if you group them in hashes of 1,000 posts? How many nodes if each node uses 25 GB?

::::deep[Solution to Exercise 1]
- **Separate keys**: each small string key costs ~70–90 bytes (dictEntry, the key's SDS, robj, allocator overhead). 2 billion keys × ~80 B ≈ 160 GB, plus ~1.3× fragmentation ≈ 210 GB → 9 nodes of 25 GB. It's also past the practical "250 million keys per instance", so you need ≥ 8 nodes just for the key count.
- **Hashes of 1,000 posts** (field `{post_id}:{type}`, 4,000 fields/hash): that exceeds the default listpack threshold (`hash-max-listpack-entries 128`), so group smaller: 32 posts/hash = 128 fields. Each listpack field is ~15–20 bytes → 2 billion × ~18 B ≈ 36 GB, plus hash key overhead (15.6 million keys × ~100 B ≈ 1.6 GB) ≈ 40 GB → 2 nodes, plus replicas.
- Conclusion: small hashes save ~5× RAM. The cost: no per-counter TTL (per-field TTL only arrived in Redis 7.4), and readers must know how to compute the hash key.
- Throughput: 1M QPS still needs ~15–20 masters, so the node count is decided by CPU, not RAM. That's worth saying out loud in an interview.
::::

## Remember

- [ ] Six cache tiers; closer to the client is cheaper and harder to invalidate.
- [ ] A buffer isn't a cache: its data exists nowhere else, so losing it is final.
- [ ] One Redis ~50K SET/s, ~80K GET/s, ≤ 32 GB; node count is usually set by CPU.
- [ ] Like counter: unique `(post_id, user_id)` in the DB, `HINCRBY` in Redis, batched.
- [ ] Hot keys: split into N sub-keys or batch increments for 100 ms.
- [ ] Unread broadcasts: a `last_read_id` pointer, no fan-out of 10 million commands.

## Useful phrases for interviews

- "Each cache tier has its own invalidation story."
- "We never purge the CDN because file names carry a content hash."
- "A near cache with a five-second TTL absorbs the hottest keys."
- "A viral post turns its counter into a hot key."
- "Counters are flushed to the database write-behind every few seconds."
- "The like table is the source of truth, Redis only holds the count."
- "Incrementing ten million counters is a fan-out we can avoid."
- "Each user keeps a read pointer into the broadcast stream."
- "A Bloom filter has false positives but never false negatives."
- "HyperLogLog gives a cardinality estimate within one percent."
