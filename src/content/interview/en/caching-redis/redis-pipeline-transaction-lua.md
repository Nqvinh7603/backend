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

A pipeline sends many commands in one trip and is not atomic. `MULTI/EXEC` runs a block without interleaving but never rolls back. Lua is atomic and can branch on what it read.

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

## 1. A pipeline cuts round trips when loading 1,000 keys

If one round trip between the app and Redis takes 0.5 ms, running `SET` for 1,000 keys one by one spends 500 ms just waiting on the network. A pipeline sends them in bulk and collects the replies together, in a few trips. Other clients' commands can still slip in between, and if one command fails the later ones still run.

## 2. `MULTI/EXEC` runs as one block, with no rollback

Commands after `MULTI` are only queued, and they run back to back at `EXEC`. A `GET` in the middle therefore has no value yet for the app to check. If one command fails while running, the others still take effect. Choose this when you already know what to write, such as `HSET` together with `EXPIRE`.

## 3. Decrementing stock with Lua without going negative

Whether to decrement depends on the current number, so this job needs Lua:

```lua
local s = tonumber(redis.call('GET', KEYS[1]) or '0')
if s < tonumber(ARGV[1]) then return -1 end     -- not enough stock
return redis.call('DECRBY', KEYS[1], ARGV[1])   -- atomic decrement
```

All of Redis waits while a script runs, so don't loop over big sets. If the script fails partway, what it already wrote stays. On Redis Cluster every key must be passed through `KEYS` and sit in the same slot, usually with a hash tag such as `{order:42}`.

## Follow-up questions

- **What is `WATCH` for?** Optimistic locking: if the key changes before `EXEC` it aborts and you retry; under heavy contention Lua is better.
- **Can you combine a pipeline with `MULTI`?** Yes, and clients often do: `MULTI/EXEC` makes it atomic, the pipeline saves trips.
- **Trap:** Putting `GET` and `DECRBY` in one pipeline and assuming it is safe. `DECRBY` runs whatever `GET` returns, so stock can still go negative.
