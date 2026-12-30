---
title: "Caching in system design: cache tiers, the limits of Redis, and a 1-million-QPS counter case study"
description: "A viral post gets 10,000 likes a second and takes the whole feed down with it. Starting from that small counter and going up to a million a second: how much one Redis can take, which numbers live in Redis, which must be in the database, and where to stop traffic earlier."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [caching, cdn, redis, counter, hyperloglog, bloom-filter]
---

> **Caching in system design** series: **1. Multi-level cache and counters** · [2. Rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis)

:::summary
Don't add to one database row while thousands of people are clicking. Record who liked in a table with a unique constraint, keep the count in Redis, and write the number down once every few seconds. Stop reads as close to the user as you can, as long as anyone is allowed to see that data.
:::

::::sheet
### Cache tiers from the browser to the database
The same data can be cached in several tiers. Tiers closer to the user are cheaper to read but harder to clear.

```mermaid
flowchart TD
  C["Client: Cache-Control, ETag"] --> CDN["CDN: static files, hashed names"]
  CDN --> P["Reverse proxy"]
  P --> L["Local cache: Caffeine, ns"]
  L --> R["Redis: shared, ~0.5 ms"]
  R --> DB["Database: buffer pool"]
```

### Redis as a cache, a buffer and shared storage
Redis often plays three roles, each with its own risk.

- A **cache** keeps a copy in RAM for fast reads.
- A **buffer** holds data not yet in the DB, so a loss is permanent.
- App instances share sessions.
- Personal responses without `Cache-Control: private` can leak via a CDN.

### The limits of one Redis instance
Redis runs commands on one thread, so CPU usually hits its limit before RAM. Then move to Redis Cluster.

| Metric | Reference value |
| --- | --- |
| `SET` / `GET` | ~50K / ~80K commands/s |
| Recommended RAM | ≤ 32 GB per instance |
| `maxclients` | 10,000 by default |

### Counting likes with HINCRBY and batched DB writes
The `UPDATE ... count + 1` statements for one post wait for each other because they change the same row. Count with `HINCRBY` and write the total every 5 seconds.

```mermaid
flowchart TD
  U["User likes"] --> API["Like service"]
  API -->|"INSERT unique"| DB["post_like"]
  API -->|"new row: HINCRBY"| R["Redis counters"]
  R -->|"job every 5 s, batched"| PC["post_count"]
```

### Choosing a Redis data structure
Redis has built-in structures for many common problems.

| Problem | Structure |
| --- | --- |
| Read then write without a race | Lua script |
| Cancel an order after 15 min | ZSET, score = time to cancel |
| Count unique IPs in 12 KB | HyperLogLog |
| Does this username exist? | Bloom filter |

### Remember
- To count unread shared messages, store one `last_read_id` per user.
- Static files with a hash in the name are cached for 1 year.
- For hot keys, add Caffeine with a TTL of 1–2 seconds.
- MySQL 8.0 removed the query cache.
### Interview points
- How does a cache differ from a buffer? → A cache is a copy, a buffer holds undelivered data.
- Can single-threaded Redis have races? → Each command is atomic, but `GET` then `SET` still races.
- How do you count 1 million likes a second? → Unique in the DB, `HINCRBY` on Redis Cluster, batched writes.
### Common mistakes
- Believing single-threaded Redis rules out races between clients.
- Calling `HINCRBY` on every click, so double-clicks count twice.
- Incrementing `unread` for 10 million users per shared message.
::::

A post takes off and 10,000 people like it every second, each click running `UPDATE post_count SET like_count = like_count + 1 WHERE post_id = ?`. The database lets them change that row one at a time, so it handles a few hundred updates a second. Everyone else waits, holding a connection, and other pages stop loading too.

## Store likes in the database, count the total in Redis

**Who liked goes in the database, because it must be right. The total is counted in Redis and written down every 5 seconds.**

```java
public void like(long postId, long userId) {
    int inserted = jdbc.update(
        "INSERT INTO post_like(post_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
        postId, userId);                           // unique (post_id, user_id): a double-click gives 0
    if (inserted == 1) {
        redis.opsForHash().increment("post:" + postId, "like", 1);   // HINCRBY, atomic
        redis.opsForSet().add("dirty:posts", String.valueOf(postId));
    }
}

@Scheduled(fixedDelay = 5000)
void flush() {                                     // batched: one UPDATE per dirty post
    for (String id : redis.opsForSet().pop("dirty:posts", 1000)) {
        long likes = Long.parseLong((String) redis.opsForHash().get("post:" + id, "like"));   // StringRedisTemplate
        jdbc.update("UPDATE post_count SET like_count = ? WHERE post_id = ?", likes, Long.parseLong(id));
    }
}
```

```mermaid
flowchart LR
  U["User like"] --> API["Like service"]
  API -->|"INSERT ... ON CONFLICT DO NOTHING"| DB[("post_like")]
  API -->|"only on a new insert: HINCRBY"| R[("Redis")]
  R -->|"job every 5 s, batched"| DB2[("post_count")]
```

| Data | Requirement | Where it lives |
| --- | --- | --- |
| Who liked | Must be right | `post_like`, one row per person, so no waiting |
| Total | May be a few seconds late | Redis, then collected into `post_count` |

- Double-clicks and resends: the unique constraint makes the second insert add 0 rows, so nothing is counted.
- 50,000 likes in 5 seconds: `post_count` is still updated once.

If the app dies between the insert and the increment, or Redis loses data, the count is short. Recount from `post_like` every night. Don't do this with wallet balances or stock, which must be right when written.

## Redis Cluster and hot keys at a million likes a second

**Redis Cluster spreads load by key, so adding machines doesn't help one key that is too hot.**

One Redis handles about 50,000 `SET` or 80,000 `GET` commands a second. A million likes need 15 to 20 masters if the load is even. The command thread hits its limit before RAM does.

A viral post puts the load on one key, and one key lives on one node. This is called a hot key:

| Hot key | How to reduce the load |
| --- | --- |
| Reads | Keep the number in the service's memory with Caffeine for a second or two |
| Writes | Split the counter into several keys, add them up when reading |

To count distinct viewers, use HyperLogLog, 12 KB per counter. It is off by about 0.81% and can't tell whether one particular person has viewed the page.

## Reducing reads to Redis with a CDN and Cache-Control

**The cheapest read never reaches your server, but a CDN may only keep public data.**

| Data | How to cache it |
| --- | --- |
| Images, CSS, JavaScript | Content hash in the file name, kept for a year |
| Public responses | A few seconds on the CDN |
| Data that changes often | Short TTL in the browser and CDN, longer in Redis |
| Carts, balances, personal data | `Cache-Control: private` or `no-store` |

The closer a copy is to the user, the harder it is to delete: you can delete a Redis key, not the copy on a customer's device. Forget the last row and the CDN may show one customer's cart to another.

## Exercises

### Exercise 1: Fix a Redis like counter that counts too many

AI wrote this endpoint with the note "Redis is single-threaded, so it never miscounts". A week later a post liked by 1,200 people shows 1,530. Find the bugs and fix them.

```java
public void like(long postId, long userId) {
    Long count = (Long) redis.opsForValue().get("likes:" + postId);
    redis.opsForValue().set("likes:" + postId, count == null ? 1 : count + 1);
    likeRepo.save(new PostLike(postId, userId));
}
```

::::deep[Solution 1]
The extra 330 come from never checking whether this person already liked the post. Double-clicks, network resends and a second device all add one.

There are two more bugs. `GET` then `SET` is two commands and Redis only guarantees each one, so two requests that both read 10 both write 11, and you count too few. The counter also goes up before the database save, so if `save` fails the number has already changed.

Fix it as in the post: a unique constraint, `INSERT ... ON CONFLICT DO NOTHING`, and `HINCRBY` only when a row was added. Then run `SELECT COUNT(*) FROM post_like WHERE post_id = ?` to repair the numbers that are already wrong.
::::

### Exercise 2: Count unread notifications for 10 million users

The bell icon needs to show the number of unread messages. For a promotion sent to all 10 million users, AI offers two designs. A runs `INCR unread:{user}` for every user. B gives shared messages an increasing id, each user stores `last_read_id`, the last one they read, and the count is worked out when they open the app. Which do you pick, and when would you change your mind?

::::deep[Solution 2]
Pick B. A costs 10 million commands per promotion, about 200 seconds at 50,000 commands a second, mostly for people who won't open the app that day. If the worker dies halfway, half of them never see it. B writes one row, and when the app opens `ZCOUNT broadcasts (last_read +inf` gives the number.

Switch to `INCR` when the message belongs to one person, such as a comment on your post, because each message touches a single key. Real systems often use both and add them up.
::::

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
