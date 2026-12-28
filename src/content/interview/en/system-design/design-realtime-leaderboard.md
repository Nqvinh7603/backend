---
status: hidden
title: "Design a real-time leaderboard for 10 million players: the top 100 and my own rank?"
level: senior
access: pro
order: 620
subtopic: deep-designs
tags: [leaderboard, redis, sorted-set, ranking]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, redis-latency-hot-key-big-key, design-ticket-flash-sale-no-oversell]
quiz:
  question: "A leaderboard uses a Redis sorted set. Two players both have 900 points; whoever got there first should rank higher. How?"
  options:
    - "Let Redis order them by write time on its own"
    - "Re-sort by time in Java after fetching the top 100"
    - "Store the time reached in a second sorted set"
    - "Fold points and time into one score: points × 10^10 + (MAX − time)"
  answer: 3
  why: "On equal scores Redis orders members alphabetically, not by time. Folding the time into the low part of the score gives the right order inside Redis, including when you ask one player's rank."
  wrong:
    - "On equal scores Redis orders members lexicographically; it does not remember who was written first."
    - "That only fixes the 100 fetched. A single player's rank from Redis is still wrong, and a tie group can be cut at the 100 mark."
    - "Redis cannot order one sorted set by another. You still merge both in the app, and ranks stay wrong on ties."
---

## Short answer

Use a Redis sorted set, a collection always kept in score order. The DB keeps the score history.

| Question | Command | Cost |
| --- | --- | --- |
| Add points | `ZINCRBY lb 50 u42` | O(log N) |
| Top 100 | `ZRANGE lb 0 99 REV` | O(log N + 100) |
| My rank | `ZREVRANK lb u42` | O(log N) |

**3 points to say:**

1. A sorted set returns top and rank in milliseconds.
2. Ties: fold the time into the score.
3. The DB is the source of truth; Redis can be rebuilt.

## 1. Ranking with `COUNT(*)` counts everyone above you

The query `SELECT COUNT(*) FROM player WHERE score > 900` is enough to work out a rank. But for the player in 5 millionth place the database counts nearly 5 million rows every time they open the app, even with an index on `score`.

A sorted set keeps the order ready, so `ZREVRANK` finds the rank quickly, counting from 0.

## 2. Ranking the earlier player higher on a tie

When two players both have 900 points, Redis orders them by member name. Fold the time into the score: `points × 10^10 + (MAX − time)`, with time in seconds. Whoever arrived earlier has the larger tail and ranks higher.

A score is a double, exact only up to 2^53, so this formula has room for about 900,000 points. Each time points are added, recompute the whole score and use `ZADD` in place of `ZINCRBY`.

## 3. About 1 GB of memory, with boards split by season and region

10 million members at roughly 100 bytes each fit one Redis node. Weekly or regional boards get their own keys, such as `lb:2026-w50` and `lb:vn`, with a TTL once the season ends. If you need several nodes, split by region and merge each region's top 100 to get the global top.

## Follow-up questions

- **What if Redis loses its data?** Rebuild from the score table in the DB.
- **Does the player at rank 5 million need an exact number?** Usually not. "Top 50%" is enough.
- **Trap:** Caching the `ORDER BY` result only helps with the top 100, and scores change so often that the cache goes stale quickly. Each player's own rank still has to be counted again.
