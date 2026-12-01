---
title: "Why is Redis fast despite being single-threaded, and is Redis 6+ still single-threaded?"
level: junior
access: free
order: 220
subtopic: redis-core
tags: [redis, performance, threading]
posts: [redis-ben-trong-vi-sao-nhanh, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [redis-use-cases-data-structures, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
quiz:
  question: "Redis runs commands on one thread. App code does `GET stock`, subtracts 1 in Java, then `SET stock`. Is there a race condition?"
  options:
    - "No, since Redis is single-threaded every operation is sequential"
    - "Yes, because another client's command can slip in between `GET` and `SET`"
    - "No, since Redis 6 I/O threads lock the key being read"
    - "Yes, because the two commands can run in parallel on two threads"
  answer: 1
  why: "Each command is atomic, but read, compute in the app, then write is two commands, so others can interleave. Commands still run one at a time on one thread; use `DECR`, Lua or `WATCH`/`MULTI`."
---

## Short answer

Redis is fast because **the data lives in RAM**, its **data structures are optimized**, and **one event loop** (epoll) serves thousands of connections **with no locks or context switches**. Since Redis 6 socket I/O can be multi-threaded, but **commands still run one by one on a single main thread**.

```mermaid
flowchart TD
  C["Thousands of connections"] --> IO["I/O threads, Redis 6+"]
  IO --> E["One thread runs commands"]
  E --> RAM["Data in RAM"]
  E -->|"heavy work"| BG["Background: lazy free, BGSAVE"]
```

**3 points to say:**

1. A command takes **microseconds**, a network round trip 0.1–1 ms: **the network is the bottleneck**, and one instance easily reaches **100K+ ops/second**.
2. **Each command is atomic**, but a `GET` → compute in the app → `SET` sequence is **not**: use `DECR`, Lua or `WATCH`/`MULTI`.
3. **One slow command blocks everyone** (`KEYS *`, `DEL` on a big key): use `UNLINK` and lazy free.

## 1. Where does a request's time go?

| Part | Time |
|---|---|
| Executing `GET` on the CPU | Around a microsecond |
| Network round-trip | 0.1–1 ms |

So a single-threaded instance easily reaches **100K+ ops/second**, more with pipelining.

## 2. What does single-threading buy?

**Every command is atomic**, with no internal locking. `INCR`, `SET NX`, a `MULTI/EXEC` or a Lua script run to completion **without interleaving**.

## 3. So the app has no race conditions?

**No.** A `GET` → compute in the app → `SET` sequence is **several commands**, and another client can slip in between:

```text
A: GET stock -> 10      B: GET stock -> 10
A: SET stock 9          B: SET stock 9   // one decrement lost
```

Fix it with atomic commands (`DECR`, `HINCRBY`), a Lua script, or `WATCH`/`MULTI` (optimistic locking).

## 4. What's the downside of a single thread?

**One slow command blocks everyone**: `KEYS *`, `HGETALL` on a million-field hash, `DEL` of a big key, a long Lua script all spike p99 for every client. What's offloaded from the main thread:

- **`UNLINK`, lazy free** (Redis 4+): memory freed on a background thread.
- **`io-threads`** (Redis 6+) for network I/O; Redis 8 reworked this, commands still run on one thread.
- **Persistence** (BGSAVE, AOF rewrite) runs in a child process.

## Follow-up questions

- **How do you use more cores?** Run several instances or Redis Cluster; or consider KeyDB/Dragonfly.
- **What does 100% CPU on one core mean?** Time to shard, not to buy a machine with more cores.
- **Trap:** "Redis is single-threaded, so the app can never race." Races happen **between** commands, not inside one.
