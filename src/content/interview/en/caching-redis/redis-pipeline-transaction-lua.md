---
title: "How do pipelining, MULTI/EXEC and Lua scripts differ in Redis?"
level: mid
access: free
order: 260
subtopic: redis-core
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
---

## Short answer

A **pipeline** only **cuts network round trips** and is not atomic. **`MULTI/EXEC`** runs a block of commands **without interleaving** but **has no rollback**. A **Lua script** runs **atomically on the server** and **can branch** on what it reads.

```mermaid
flowchart TD
  Q{"What do you need?"} -->|"only fewer round trips"| P["Pipeline"]
  Q -->|"a block, no interleaving"| M["MULTI/EXEC"]
  Q -->|"read, then decide write"| L["Lua script"]
  M -->|"needs a condition"| W["WATCH, retry on change"]
```

**3 points to say:**

1. A **pipeline** sends many commands at once and is **not atomic**; **MULTI/EXEC** can't read results midway, and a failed command is **not rolled back**.
2. **`WATCH`** is an optimistic lock: under heavy contention it **retries constantly**, so Lua is usually better.
3. **Lua** handles "read, then decide to write"; keep scripts **short** because they block the whole instance; on Cluster all keys must share **one slot**.

## 1. How do the three differ?

| Aspect | Pipeline | MULTI/EXEC | Lua (`EVAL`/`FCALL`) |
|---|---|---|---|
| Fewer RTTs | Yes | Yes (with pipelining) | Yes, one command |
| Atomic | No | Yes | Yes |
| Conditional logic | No | Only via `WATCH` | Yes |
| One command fails | Others still run | Others still run, no rollback | Stops at the error; earlier writes stay |

## 2. What is `WATCH` for?

`WATCH key` + `MULTI/EXEC` is **optimistic locking**: if the key changes before `EXEC`, the transaction returns null and the client retries. **Under high contention it retries constantly**, so Lua is usually better.

## 3. A Lua example: decrement stock without going negative?

```lua
local s = tonumber(redis.call('GET', KEYS[1]) or '0')
if s < tonumber(ARGV[1]) then return -1 end     -- not enough stock
return redis.call('DECRBY', KEYS[1], ARGV[1])   -- atomic decrement
```

## 4. What should you watch with Lua?

- **Long scripts block the whole instance**: keep them short, no loops over large sets.
- **Redis Cluster**: all keys of a script must be **in the same slot** (hash tag `{order:42}`).
- **Pass keys via `KEYS`**, don't build them into strings.
- **Redis 7 Functions** (`FUNCTION LOAD`, `FCALL`): manage scripts as libraries that survive restarts.

## Follow-up questions

- **How much does pipelining help?** 1,000 commands go from 1,000 RTTs to a few; use it for bulk loads, not when you need atomicity.
- **Do Redis transactions roll back?** No: a syntax error cancels the whole block, a runtime error fails only that command.
- **What if a script runs too long?** `lua-time-limit`/`busy-reply-threshold` only make Redis answer BUSY; they don't kill a script that has already written.
- **Trap:** "A pipeline is a transaction." Other clients' commands can still interleave with the pipelined ones.
