---
title: "Why is Redis fast despite being single-threaded, and is Redis 6+ still single-threaded?"
level: junior
access: free
order: 30
tags: [redis, performance, threading]
posts: [redis-ben-trong-vi-sao-nhanh, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [redis-use-cases-data-structures, redis-pipeline-transaction-lua, redis-latency-hot-key-big-key]
---

## Short answer

Redis is fast because data lives in RAM, its data structures are tightly optimised, and a single event loop using I/O multiplexing (epoll) serves thousands of connections with no locking or context-switch overhead. The bottleneck is usually the network, not the CPU. Since Redis 6, socket reads/writes can run on multiple I/O threads, but commands are still executed sequentially on one main thread.

## Deep dive

A `GET` costs microseconds of CPU; most of a request's time is the network round trip (0.1–1 ms). That is why one single-threaded instance easily does 100K+ ops/s, and more with pipelining.

Single-threading gives one big benefit: every command is atomic with no internal locking. `INCR`, `SET NX`, a `MULTI/EXEC` block or a Lua script runs to completion without interleaving.

But per-command atomicity does not remove race conditions in your app. A `GET` → compute in app → `SET` sequence is several commands, and another client can slip in between:

```text
A: GET stock -> 10      B: GET stock -> 10
A: SET stock 9          B: SET stock 9   // one decrement lost
```

Fixes: use atomic commands (`DECR`, `HINCRBY`), a Lua script, or `WATCH`/`MULTI` (optimistic locking).

The downside of one thread: one slow command blocks everyone. `KEYS *`, `HGETALL` on a million-field hash, `DEL` of a big key, or a long Lua script all spike p99 for every client. Redis 4+ added `UNLINK` and lazy free to release memory on a background thread; Redis 6 added `io-threads` for network I/O (Redis 8 rewrote it; commands still run on one thread); persistence (BGSAVE, AOF rewrite) runs in a child process.

## Tips & follow-ups

- Make clear that "single-threaded" refers to command execution; Redis still has background threads for lazy free, AOF fsync and I/O.
- Follow-up: how to use more cores? Run several instances or Redis Cluster, or consider KeyDB/Dragonfly.
- Senior point: one core pinned at 100% is a signal to shard, not to buy a box with more cores.
- **Common misconception:** since Redis is single-threaded, the app can never race. Races happen between commands, not inside one.
