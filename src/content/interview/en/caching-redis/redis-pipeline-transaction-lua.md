---
title: "How do pipelining, MULTI/EXEC and Lua scripts differ in Redis?"
level: mid
access: free
order: 90
tags: [redis, pipeline, lua, atomicity]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [why-redis-single-threaded-fast, redis-distributed-rate-limiter, redis-distributed-lock-basics]
---

## Short answer

Pipelining is purely a network optimisation: send many commands in one go to cut round trips, with no atomicity. `MULTI/EXEC` queues commands and runs them as one uninterrupted block, but you cannot read results mid-way and there is no rollback. A Lua script runs atomically on the server and can branch on what it reads, so it is the tool for "read, then decide what to write" logic.

## Deep dive

| | Pipeline | MULTI/EXEC | Lua (`EVAL`/`FCALL`) |
|---|---|---|---|
| Fewer RTTs | Yes | Yes (when pipelined) | Yes, one command |
| Atomic | No | Yes | Yes |
| Conditional logic | No | Only via `WATCH` (optimistic) | Yes |
| One command fails | Others still run | Others still run, no rollback | Stops at the error, earlier writes stay |

`WATCH key` + `MULTI/EXEC` is optimistic locking: if the key changes before `EXEC`, the transaction returns null and the client retries. Under heavy contention it keeps retrying, so Lua is usually better.

Example: decrement stock without going negative.

```lua
local s = tonumber(redis.call('GET', KEYS[1]) or '0')
if s < tonumber(ARGV[1]) then return -1 end
return redis.call('DECRBY', KEYS[1], ARGV[1])
```

Lua caveats: a long script blocks the whole instance (keep scripts short, no loops over large sets); in Redis Cluster all keys of a script must be in the same slot (use a hash tag like `{order:42}`); pass keys via `KEYS`, not string concatenation. Redis 7 adds Functions (`FUNCTION LOAD`, `FCALL`) to manage scripts as libraries that survive restarts.

## Tips & follow-ups

- Pipelining turns 1000 commands from 1000 RTTs into a few; use it for bulk loads, not when you need atomicity.
- Follow-up: do Redis transactions roll back? No: a syntax error aborts the whole block, a runtime error fails only that command.
- Senior point: `lua-time-limit`/`busy-reply-threshold` only makes Redis reply BUSY; it does not kill a script that has already written.
- **Common misconception:** a pipeline is a transaction. Other clients' commands can still interleave between pipelined commands.
