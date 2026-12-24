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

Use a **Redis sorted set** (a set with scores, always kept sorted): adding points, the top list and a rank are all **O(log N)**. The DB keeps the score history.

| Question | Command | Cost |
| --- | --- | --- |
| Add points | `ZINCRBY lb 50 u42` | O(log N) |
| Top 100 | `ZREVRANGE lb 0 99` | O(log N + 100) |
| My rank | `ZREVRANK lb u42` | O(log N) |

**3 points to say:**

1. A sorted set returns top and rank in milliseconds.
2. Ties: fold the time into the score.
3. The DB is the source of truth; Redis can be rebuilt.

## 1. Why not `ORDER BY score` in SQL?

Like a tournament board where "what's my rank" means counting everyone above you by hand. `COUNT(*) WHERE score > ?` over 10 million rows, every time someone opens the app, is too expensive. A sorted set keeps the order, so a rank is just a walk down the tree.

## 2. Sizing and memory?

- 10 million members × ~100 bytes ≈ **1 GB of RAM**: one Redis node holds it.
- 50k score updates per second: one node copes; beyond that, batch points per second.

## 3. Weekly and regional boards?

- Separate keys: `lb:2026-w50`, `lb:vn`; set a TTL when the season ends.
- Too big for one board: split by region; the global top = merge each region's top 100.

## Follow-up questions

- **Redis loses data?** Rebuild from the score table in the DB or from the event log.
- **Does rank 5 million need to be exact?** No; "top 50%" is enough; exactness matters only near the top.
- **Limits of the combined score?** Scores are doubles, exact only up to 2^53; adding points means recomputing the whole score and `ZADD`, not a plain `ZINCRBY`.
- **Trap:** "Caching the `ORDER BY` result is enough." Scores change constantly, so the cache is stale at once.
