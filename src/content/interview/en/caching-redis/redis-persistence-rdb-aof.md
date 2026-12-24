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
  wrong:
    - "AOF does log every command, but `everysec` only fsyncs to disk once a second. Whatever is not yet fsynced is lost in a crash."
    - "That is the RDB-only case. With AOF, commands after the snapshot are still in the AOF file."
    - "AOF appends each write command to the file as it happens, not at shutdown."
---

## Short answer

**RDB** snapshots all data periodically: compact, fast to load, but **loses every change** since the last snapshot. **AOF** **logs every write command**: with `everysec` you lose at most about **1 second**.

```mermaid
flowchart TD
  Q{"How much can a crash lose?"} -->|"a few minutes"| R["RDB only"]
  Q -->|"about 1 second"| A["AOF everysec + RDB"]
  Q -->|"almost nothing"| D["Primary data in a DB"]
```

**3 points to say:**

1. Production usually turns on both RDB and AOF.
2. Taking a snapshot can nearly double RAM use.
3. Never use Redis as the primary store for money.

## 1. How do the two differ?

Like photographing a room every hour (RDB) versus logging every item you move (AOF).

| | RDB | AOF |
|---|---|---|
| Content | a point-in-time snapshot | a log of write commands |
| Lost on crash | since the last snapshot (minutes) | `everysec`: about 1 second |
| Restore | fast | slower (replays commands) |

## 2. Does taking a snapshot slow Redis down?

A little. The `fork()` call can block for tens to hundreds of ms with 20–30 GB of data. Afterwards, every memory page changed during the snapshot gets copied, so RAM can **nearly double**: leave headroom.

## 3. Can Redis be the primary store?

Yes, if the data fits in RAM and losing about 1 second on a crash is acceptable.

| Fits | Does not fit |
|---|---|
| sessions, shopping carts, leaderboards | account balances, orders |

## Follow-up questions

- **Is `appendfsync always` slow?** Yes, one disk sync per write command; throughput drops sharply.
- **How do you back it up?** Copy the RDB file to object storage regularly, and test a real restore.
- **Trap:** "AOF with `everysec` never loses data." It still loses up to about 1 second, plus whatever had not reached a replica at failover.
