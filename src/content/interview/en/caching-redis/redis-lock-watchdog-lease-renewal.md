---
title: "Work runs longer than a Redis lock TTL: can you renew (watchdog), and what are the pitfalls?"
level: senior
access: max
order: 450
subtopic: redis-patterns
tier: extended
tags: [distributed-lock, redis, lease, redisson]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-lock-fencing-token, redis-pipeline-transaction-lua]
quiz:
  question: "Lock TTL is 30s; jobs average 25s but p99 is 90s. You only raise TTL to 120s. What is the biggest risk?"
  options:
    - "Redis runs out of memory because keys live longer"
    - "Dead holders block others for 120s; long TTL slows recovery; pause can still overlap workers"
    - "Lua scripts cannot delete keys with long TTL"
    - "Redisson does not support TTL > 30s"
  answer: 1
  why: "A long TTL delays failover when the holder dies silently. Two processes can still overlap on a pause longer than a short TTL; a huge TTL only delays the problem. A controlled watchdog renewal plus fencing beats one oversized fixed TTL."
  wrong:
    - "A lock key is a few dozen bytes; living 30 or 120 seconds makes no real difference to memory."
    - "Lua deletes the key with `DEL` like any client. The TTL length does not matter."
    - "Redisson lets you set any lease time. 30 seconds is only the watchdog default."
---

## Short answer

Use a **short TTL** and **watchdog renewal** (Lua + token), not a huge TTL. **Fencing** still matters for writes.

```mermaid
flowchart TD
  L["SET NX PX"] --> W["Work"]
  W --> R{"Renew token?"}
  R -->|"yes"| W
  R -->|"crash"| X["TTL frees lock"]
```

**3 points to say:**

1. Short TTL + safe renewal beats one very long TTL.
2. Renewal must be **atomic** and only while your token still owns the key.
3. Renewal does not replace **fencing tokens** on the storage side.

## 1. What does a watchdog (Redisson) do?

Like extending a hotel stay: only extend while you are still in the room (thread alive, correct token), not lock the room forever after you leave.

- A background thread runs Lua: `if GET == token then PEXPIRE`.
- Process crash → no renewal → lock frees after TTL.
- **Do not renew forever** on jobs without a business deadline.

Basics with `SET NX PX`: [distributed lock basics](https://steelreed.com/en/interview/caching-redis/redis-distributed-lock-basics/).

## 2. Common pitfalls?

| Pitfall | Effect |
|---|---|
| TTL >> runtime | Dead holder blocks others for a long time |
| Client `EXPIRE` separate from `GET` | You extend someone else’s lock |
| Renew after work finished (forgot unlock) | Lock lives another full TTL |
| Redis lock only, plain DB writes | GC pause: two workers write |

Pause/failover: [fencing token](https://steelreed.com/en/interview/caching-redis/redis-lock-fencing-token/).

## 3. When skip renewal?

- Work must have a **hard upper bound**; split batches in the scheduler.
- **DB locks** (`FOR UPDATE`) or optimistic versions are enough for single-DB data.
- Only **thundering-herd control** (one node builds cache): short lock, accept duplicate work on miss.

## Follow-ups

- **Does Redlock replace a watchdog?** Redlock reduces multi-master risk; it does not stop pause issues or replace fencing.
- **Renew every second?** Extra Redis load; usually renew every 1/3 of the TTL (Redisson: every 10 s for a 30 s TTL).
- **Trap:** “A watchdog makes locks perfectly safe.” You still need fencing or DB locks for critical data.