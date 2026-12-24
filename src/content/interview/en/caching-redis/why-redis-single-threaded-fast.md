---
title: "Why is Redis fast despite being single-threaded, and is Redis 6+ still single-threaded?"
level: junior
access: pro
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
  wrong:
    - "Sequential holds per command only. This is two commands plus a calculation done outside Redis."
    - "I/O threads only read and write sockets. Commands still run on one thread, and Redis locks no keys."
    - "The race is real, but not from parallelism. Commands still run one at a time on one thread; another just slips in between."
---

## Short answer

Redis is fast because **data lives in RAM** and **one thread** runs commands, so **no locks** are needed. Each command is **atomic**, but `GET`, compute in the app, then `SET` is **two commands**, so other clients can still slip in.

```mermaid
flowchart TD
  C["Thousands of connections"] --> IO["I/O threads, Redis 6+"]
  IO --> E["One command thread"]
  E --> RAM["Data in RAM"]
  E -->|"heavy work"| BG["Background: lazy free, BGSAVE"]
```

**3 points to say:**

1. The bottleneck is the network, not the CPU.
2. Several commands in a row are not atomic.
3. One slow command blocks everyone.

## 1. Where does a request's time go?

Like a noodle shop with one cook: each bowl takes seconds, and customers mostly wait on the walk there. More cooks would only fight over the stove.

| Part | Time |
|---|---|
| Running `GET` | microseconds |
| Network round trip | 0.1–1 ms |

One instance easily does **100K+ commands per second**. Since Redis 6, socket reads and writes can be multi-threaded, but **commands still run on one thread**.

## 2. Is the app free of race conditions now?

**No.** Two clients decrement stock:

```text
A: GET stock -> 10      B: GET stock -> 10
A: SET stock 9          B: SET stock 9   // one decrement lost
```

Fix it with an atomic command (`DECR`), a Lua script, or `WATCH`/`MULTI`.

## 3. What is the downside of one thread?

**One slow command blocks every client**: `KEYS *`, `DEL` on a huge key, a long Lua script.

- Use `SCAN` instead of `KEYS`, `UNLINK` instead of `DEL` (freed in the background).
- Saving to disk (BGSAVE) runs in a child process.

## Follow-up questions

- **How do you use many cores?** Run several instances or Redis Cluster.
- **What does one core at 100% mean?** You need to shard, not buy a machine with more cores.
- **Trap:** "Redis is single-threaded, so the app has no race conditions." Races happen **between** commands, not inside one.
