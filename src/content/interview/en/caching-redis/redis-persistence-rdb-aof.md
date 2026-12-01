---
title: "How do RDB and AOF differ, and can Redis be your primary data store?"
level: mid
access: pro
order: 250
subtopic: redis-core
tags: [redis, persistence, rdb, aof]
posts: [redis-persistence-replication-cluster, redis-cau-truc-du-lieu-thuc-te]
related: [redis-replication-sentinel-cluster, redis-queue-streams-vs-kafka, redis-ttl-expiration-eviction]
quiz:
  question: "Redis runs AOF with `appendfsync everysec` and crashes suddenly. Roughly how much data can be lost at most?"
  options:
    - "About the last 1 second of writes"
    - "Nothing, since AOF logs every command"
    - "Every change since the last RDB snapshot"
    - "Everything, since AOF only writes on shutdown"
  answer: 0
  why: "`everysec` fsyncs once per second, so a crash loses at most about 1 second. Near-zero loss needs `always` (slow); losing back to the last snapshot is the RDB-only case."
---

## Short answer

**RDB** is a periodic **snapshot**: compact files, fast startup, but you **lose every change** since the last snapshot. **AOF** **logs every write command**: with `appendfsync everysec` you lose at most about **1 second**. Production usually **enables both**.

```mermaid
flowchart TD
  Q{"How much can a crash lose?"} -->|"a few minutes"| R["RDB only"]
  Q -->|"about 1 second"| A["AOF everysec + RDB"]
  Q -->|"almost nothing"| D["Primary data in a DB"]
```

**3 points to say:**

1. **RDB**: small, loads fast, loses up to the last snapshot; **AOF**: a command log, `everysec` loses ~1 second, bigger files, needs rewrites.
2. **`fork()` blocks briefly** (tens to hundreds of ms with 20–30 GB); **copy-on-write** can **nearly double** RAM: leave headroom, disable THP.
3. Redis as the **primary store** only for data that can lose a few seconds (sessions, carts, leaderboards), not balances or orders.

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

## Follow-up questions

- **Is `appendfsync always` slow?** Yes, one fsync per write; throughput drops sharply.
- **Does `WAIT` make Redis CP?** `WAIT numreplicas timeout` lowers the chance of loss on failover, but doesn't make Redis CP.
- **How do you back up?** Copy RDB files to object storage regularly, and actually test restores.
- **Trap:** "AOF `everysec` means never losing data." You still lose up to about 1 second, plus unreplicated writes on failover.
