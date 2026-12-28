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

Data lives in RAM and one thread runs commands, so no locks are needed. Redis 6+ can add threads for socket I/O, but commands still run on one thread. Each command is atomic; `GET` followed by `SET` is not.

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

## 1. The bottleneck is the network, not the CPU

A `GET` takes microseconds inside Redis. The packet's trip from the app to Redis and back takes 0.1–1 ms, many times longer. More command threads would only shorten the part that is already tiny, and they would need locks.

That is how one instance easily passes 100,000 commands per second. With a very large number of connections, socket reads and writes become the heavy part, so Redis 6 lets you turn on I/O threads for that work alone.

## 2. The race condition between `GET` and `SET`

Two clients read the stock, subtract 1 in Java and write it back. Redis runs every command in order and the stock is still wrong:

```text
A: GET stock -> 10      B: GET stock -> 10
A: SET stock 9          B: SET stock 9   // one decrement lost
```

Two items sold, stock down by one. For a plain decrement use `DECR`, which reads and writes in a single command. If you have to check a condition first, write a Lua script or use `WATCH`/`MULTI`.

## 3. Slow commands like `KEYS *` block every client

`KEYS *` walks every key, and no client is served meanwhile. A `DEL` on a huge key or a long Lua script causes the same stall.

To walk keys, use `SCAN`: it returns them in chunks, so other commands get a turn. To remove a big key, use `UNLINK`, which frees the memory on a background thread. Saving to disk with `BGSAVE` already happens in a child process.

## Follow-up questions

- **How do you use many cores?** Run several instances or Redis Cluster.
- **What does one core at 100% mean?** The command thread is maxed out. You need to shard; a machine with more cores won't help.
- **Trap:** If you believe single-threaded Redis removes races from your app, you will oversell. The race sits between two commands, where Redis has no idea what the app is computing.
