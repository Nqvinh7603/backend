---
title: "How do pipelining, MULTI/EXEC and Lua scripts differ in Redis?"
level: mid
access: pro
order: 260
subtopic: redis-core
tier: extended
tags: [redis, pipeline, lua, atomicity]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [why-redis-single-threaded-fast, redis-distributed-rate-limiter, redis-distributed-lock-basics]
quiz:
  question: "You must decrement stock without going negative: read the quantity, decrement only if enough. Which way is atomic and needs no retry under contention?"
  options:
    - "Pipeline `GET` then `DECRBY` in one batch"
    - "A Lua script that reads, compares and decrements on the server"
    - "`MULTI`, `GET`, check in the app, `DECRBY`, then `EXEC`"
    - "Two separate commands `GET` then `DECRBY`, since Redis is single-threaded"
  answer: 1
  why: "Lua runs atomically on the server and can branch on what it read. Inside `MULTI`, `GET` is only queued and its result arrives after `EXEC`, so the app cannot decide midway; a pipeline is not atomic."
  wrong:
    - "A pipeline sends both commands together, so `DECRBY` runs without seeing the `GET` result. It is not atomic either."
    - "Inside `MULTI`, `GET` is only queued and returns after `EXEC`. Checking in the app needs `WATCH` plus retries."
    - "Single-threaded only makes each command atomic. Between `GET` and `DECRBY` another client can decrement, and stock can go negative."
---

## Short answer

A **pipeline** only sends many commands in one trip; it is **not atomic**. **`MULTI/EXEC`** runs a block without interleaving but **never rolls back**. **Lua** runs atomically and **can branch** on what it read.

```mermaid
flowchart TD
  Q{"What do you need?"} -->|"fewer round trips"| P["Pipeline"]
  Q -->|"block without interleaving"| M["MULTI/EXEC"]
  Q -->|"read, then decide to write"| L["Lua script"]
```

**3 points to say:**

1. A pipeline is not a transaction.
2. `MULTI/EXEC` cannot read results midway.
3. Lua handles "read, then decide"; keep it very short.

## 1. How do the three differ?

Like posting many letters in one envelope (pipeline), queueing to do everything in one go (MULTI), or handing the job to a clerk who decides on the spot (Lua).

| | Pipeline | MULTI/EXEC | Lua |
|---|---|---|---|
| Atomic | no | yes | yes |
| Branch on results | no | only via `WATCH` | yes |
| One command fails | others still run | no rollback | stops; writes so far stay |

## 2. How do you decrement stock without going negative?

```lua
local s = tonumber(redis.call('GET', KEYS[1]) or '0')
if s < tonumber(ARGV[1]) then return -1 end     -- not enough stock
return redis.call('DECRBY', KEYS[1], ARGV[1])   -- atomic decrement
```

## 3. What should you watch with Lua?

- A long script blocks all of Redis: keep it short, no loops over big sets.
- Redis Cluster: every key in the script must be in the same slot (hash tag `{order:42}`).
- Pass keys through `KEYS`, never by string building.

## Follow-up questions

- **What is `WATCH` for?** Optimistic locking: if the key changes before `EXEC` it aborts and you retry; under heavy contention Lua is better.
- **How much does a pipeline help?** 1,000 commands go from 1,000 network trips to a few.
- **Trap:** "A pipeline is a transaction." Other clients' commands can still slip in between.
