---
title: "How do RDB and AOF differ, and can Redis be your primary data store?"
level: mid
access: pro
order: 110
tags: [redis, persistence, rdb, aof]
posts: [redis-persistence-replication-cluster, redis-cau-truc-du-lieu-thuc-te]
related: [redis-replication-sentinel-cluster, redis-queue-streams-vs-kafka, redis-ttl-expiration-eviction]
---

## Short answer

RDB is a periodic binary snapshot of the whole dataset: compact, fast to restart from, but you lose every change since the last snapshot. AOF logs every write command: you lose less (usually at most about 1 second with `appendfsync everysec`) but the file is larger and needs rewriting. Production setups usually enable both. Redis can be a primary store for data that tolerates losing a few seconds; not for financial data or anything needing complex queries.

## Deep dive

| | RDB | AOF |
|---|---|---|
| Content | Point-in-time snapshot | Log of write commands |
| Loss on crash | Since last snapshot (minutes) | `always`: ~0; `everysec`: ~1s; `no`: up to the OS |
| Size / restore | Small, loads fast | Large, slower replay |
| Cost | Periodic fork | fsync + periodic rewrite |

Does `BGSAVE` block Redis? The `fork()` call runs on the main thread and must copy the page table: with 20–30 GB of data it can block for tens to hundreds of ms (see `latest_fork_usec`). The child then writes the file via copy-on-write; with heavy writes during the snapshot every modified page is duplicated, so memory can nearly double. Disable Transparent Huge Pages and leave RAM headroom.

Since Redis 7.0 (and in Valkey) the AOF is multi-part: a base file (RDB format when the preamble is on) plus incremental files and a manifest, so a rewrite no longer keeps a buffer in memory. Enable `aof-use-rdb-preamble` for fast restores.

### Redis as the primary store?

Yes, if: data fits in RAM, losing about 1 second on a crash is acceptable, losing writes not yet replicated during a failover is acceptable (replication is async), and access is by key. Examples: sessions, carts, leaderboards, feature flags. Not a fit: account balances, orders, data needing ad-hoc queries, reporting, or cross-entity constraints.

## Tips & follow-ups

- Follow-up: does `appendfsync always` slow things down? Yes, one fsync per write, throughput drops sharply.
- Senior point: `WAIT numreplicas timeout` reduces loss on failover but does not make Redis a CP system.
- Mention backups: ship RDB files to object storage regularly and actually test restores.
- **Common misconception:** AOF with `everysec` never loses data. It can still lose about a second, plus unreplicated writes on failover.
