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

**Cache-aside**: reads check the cache first; on a **miss** they read the DB and store the value with a TTL. Writes update the DB, then **delete the key**.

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

## 1. What does the read path look like?

Like a fridge and the market: if it is in the fridge you grab it (hit); if not you go to the market (DB) and put some in the fridge.

```java
User u = redis.get("user:" + id);
if (u != null) return u;                       // hit
u = userRepo.findById(id).orElse(null);        // miss -> DB
if (u != null) redis.setex("user:" + id, 600, u);
return u;
```

## 2. Why do a few points of hit rate matter?

**DB load = QPS × (1 − hit rate).**

| Hit rate | DB receives (10,000 QPS) |
|---|---|
| 99% | 100 QPS |
| 95% | 500 QPS (5 times more) |

## 3. Why is a hit rate low?

- The TTL is too short.
- Keys contain constantly changing parts (timestamps, extra parameters).
- Memory is small, so keys keep getting evicted.

## Follow-up questions

- **Where do you measure the hit rate?** `keyspace_hits`/`keyspace_misses` in `INFO stats`, ideally per key type.
- **Why delete the key instead of updating it on write?** Two writers updating can land in the wrong order; deleting gives the same result however many times it runs.
- **Trap:** "A high hit rate is enough." Wrong invalidation still serves wrong data; correct matters more than fast.
