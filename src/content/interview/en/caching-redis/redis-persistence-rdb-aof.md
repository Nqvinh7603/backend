---
title: "How do RDB and AOF differ, and can Redis be your primary data store?"
level: mid
access: pro
order: 250
subtopic: redis-core
tags: [redis, persistence, rdb, aof]
posts: [redis-persistence-replication-cluster, redis-cau-truc-du-lieu-thuc-te]
related: [redis-replication-sentinel-cluster, redis-queue-streams-vs-kafka, redis-ttl-expiration-eviction]
---

## Short answer

**RDB** is a periodic binary **snapshot** of all data: compact files, fast startup, but you **lose every change** since the last snapshot. **AOF** **logs every write command**: less loss (usually at most about **1 second** with `appendfsync everysec`), but bigger files that need rewriting. Production usually **enables both**.

## 1. How do they differ?

| Aspect | RDB | AOF |
|---|---|---|
| Content | A point-in-time snapshot | A log of write commands |
| Loss on crash | Since the last snapshot (minutes) | `always`: near 0; `everysec`: ~1 s; `no`: up to the OS |
| Size / restore | Small, fast to load | Large, slower replay |
| Cost | Periodic forks | fsync + periodic rewrites |

## 2. Does `BGSAVE` block Redis?

**Yes, briefly.** `fork()` runs on the main thread and must copy the page table: 20–30 GB of data can block for **tens to hundreds of ms** (see `latest_fork_usec`).

The child then writes the file using **copy-on-write**: heavy writes during the snapshot duplicate every modified page, and memory can **nearly double**. So disable Transparent Huge Pages and **leave RAM headroom**.

## 3. How is AOF different in Redis 7?

Since Redis 7.0 (and Valkey), AOF is **multi-part**: a base file + incremental files + a manifest; rewrites no longer hold a buffer in memory. Enable `aof-use-rdb-preamble` so the base file is RDB-formatted for fast restores.

## 4. Can Redis be the primary store?

**Yes**, if the data fits in RAM, access is by key, and you accept losing about 1 second on a crash plus unreplicated writes on failover (replication is asynchronous).

| Good fit | Poor fit |
|---|---|
| Sessions, carts, leaderboards, feature flags | Account balances, orders |
| | Ad-hoc queries, reports, cross-table constraints |

## Summary

- RDB: snapshots, small, fast load, lose back to the last snapshot.
- AOF: a command log; `everysec` loses ~1 second.
- Forks block briefly; copy-on-write can double RAM.
- Production enables both, leaves RAM headroom, disables THP.
- Redis as the primary store only for data that tolerates losing a few seconds.

## Follow-up questions

- **Is `appendfsync always` slow?** Yes, one fsync per write; throughput drops sharply.
- **Does `WAIT` make Redis CP?** `WAIT numreplicas timeout` lowers the chance of loss on failover, but doesn't make Redis CP.
- **How do you back up?** Copy RDB files to object storage regularly, and actually test restores.
- **Trap:** "AOF `everysec` means never losing data." You still lose up to about 1 second, plus unreplicated writes on failover.
