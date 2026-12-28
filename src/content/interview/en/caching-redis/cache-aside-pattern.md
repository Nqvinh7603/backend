---
title: "How does cache-aside work, and why does cache hit rate matter?"
level: junior
access: free
order: 120
subtopic: cache-basics
tags: [cache-aside, hit-rate]
posts: [cache-aside-va-invalidation]
related: [cache-write-strategies, cache-invalidation-delete-vs-update, cache-db-consistency-race, spring-cache-cacheable-redis]
quiz:
  question: "A service takes 10,000 read QPS through cache-aside. Hit rate drops from 99% to 95%. How does the read load reaching the DB change?"
  options:
    - "Up about 4%, since hit rate only fell 4 points"
    - "No change, since the DB only carries write load"
    - "Up 5x, from about 100 to 500 QPS"
    - "Doubles, since a miss reads the DB and then writes the cache"
  answer: 2
  why: "DB load = QPS × (1 − hit rate): 10,000 × 1% = 100 becomes 10,000 × 5% = 500. A few points of hit rate sounds small, but the miss share grows 5x."
  wrong:
    - "DB load follows the miss rate, not the hit rate. Misses going from 1% to 5% is 5x, not 4% more."
    - "In cache-aside every miss is a DB read, so the DB still carries the reads that miss."
    - "The cache write goes to Redis, not the DB. DB reads go from 100 to 500 QPS, which is 5x."
---

## Short answer

Reads check the cache first; on a miss they read the DB and store the value with a TTL. Writes update the DB, then delete the key.

```mermaid
flowchart TD
  R["Read request"] --> C{"In the cache?"}
  C -->|"hit"| H["Return at once"]
  C -->|"miss"| D["Read the DB"]
  D --> S["SET key with TTL"]
  W["Write request"] -->|"update DB"| X["Delete key"]
```

**3 points to say:**

1. On write, update the DB first, then delete the key.
2. The DB is the source of truth; if Redis dies the app still runs.
3. A small hit-rate drop means much more DB load.

## 1. A cache miss reads the DB, later reads come from Redis

The first request for user 42 finds nothing in Redis, so it goes to the DB and the result is kept for 10 minutes. Anyone who asks for user 42 in those 10 minutes is served from Redis.

```java
User u = redis.get("user:" + id);
if (u != null) return u;                       // hit
u = userRepo.findById(id).orElse(null);        // miss -> DB
if (u != null) redis.setex("user:" + id, 600, u);
return u;
```

## 2. A hit rate drop from 99% to 95% gives the DB five times the load

95% still sounds high, so work out what falls through to the DB. At 10,000 QPS a 99% hit rate sends the DB 100 QPS, and 95% sends it 500 QPS, five times as many. The formula is QPS × (1 − hit rate), and that is the number to put an alert on.

## 3. Three causes of a low hit rate

Check these in turn:

- The TTL is too short.
- Keys contain parts that keep changing, such as a timestamp or extra URL parameters.
- Redis runs out of memory, so keys are evicted early.

## Follow-up questions

- **Where do you measure the hit rate?** `keyspace_hits` and `keyspace_misses` in `INFO stats`, ideally per key type.
- **Why delete the key instead of updating it on write?** Two writers updating can land in the wrong order; deleting gives the same result however many times it runs.
- **Trap:** A 99% hit rate says nothing about being right. Forget to delete the key on write and 99% of readers get old data.
