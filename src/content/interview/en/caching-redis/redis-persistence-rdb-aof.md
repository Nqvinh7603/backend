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

RDB takes a snapshot of all the data now and then: quick to load, but everything since the last snapshot is lost. AOF logs every write command; with `everysec` you lose at most about 1 second.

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

## 1. How much data RDB and AOF lose in a crash

Snapshot at 10:00, power cut at 10:04. With RDB alone, Redis comes back with the 10:00 file, and four minutes of carts and sessions are gone.

With AOF as well, the writes from those four minutes were already appended to a log file. Under `appendfsync everysec` Redis forces the data to disk once a second, so only the last second is at risk. Restarting from a plain log is slower because each command is replayed. Turn on both: AOF to lose less, the RDB file to copy away as a backup.

## 2. An RDB snapshot can nearly double RAM use

To take one, Redis calls `fork()` to create a child process. With 20–30 GB of data that call can block for tens to hundreds of ms, and p99 rises. After that, any memory page changed while the child is still writing the file has to be copied by the operating system. Under heavy writes that means nearly all of them, so a machine already close to its RAM limit can get Redis killed mid-snapshot.

## 3. When Redis can be the primary data store

Redis works as the primary store when the data fits in RAM and nobody is hurt by losing the last second. Sessions, shopping carts and leaderboards belong there. Keep account balances and orders in PostgreSQL and let Redis hold only a cached copy.

## Follow-up questions

- **Is `appendfsync always` slow?** Yes, each write waits for a disk sync, and throughput drops sharply.
- **How do you back it up?** Copy the RDB file to object storage regularly, and test a real restore.
- **Trap:** Turning on AOF `everysec` and promising no data loss. About 1 second can still go, plus whatever had not reached a replica at failover.
