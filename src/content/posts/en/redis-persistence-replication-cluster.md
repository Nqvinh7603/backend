---
title: "Redis: persistence, replication, Sentinel and Cluster"
description: "How Redis keeps data across restarts with RDB, AOF or both; what asynchronous replication loses on failover; how Sentinel elects a new master; how Cluster splits data into 16,384 hash slots, redirects with MOVED/ASK and restricts multi-key commands. Plus how to choose a deployment mode, and where Redis 8 and Valkey differ."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [redis-persistence, aof, rdb, redis-replication, redis-sentinel, redis-cluster]
---

> **Redis** series: [1. Redis internals: why it is fast](/en/posts/redis-ben-trong-vi-sao-nhanh) · **2. Persistence, replication, Sentinel and Cluster** · [3. Choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te)

:::summary
```mermaid
flowchart LR
  W["Write command"] --> P["Disk: RDB, AOF"]
  W --> R["Replica: asynchronous"]
  P --> P2["What survives a restart"]
  R --> R2["What a failover loses"]
  R2 --> S["Sentinel or Cluster"]
```

- RDB snapshots the whole dataset via `fork()`: fast to load, but loses every change since the last snapshot.
- AOF `everysec` (the default) loses at most ~1 second when the whole machine dies; hybrid puts RDB at the head and AOF at the tail.
- Replication is asynchronous: an "OK" can still vanish on failover; `WAIT` and `min-replicas-to-write` only narrow the risk.
- Sentinel needs a majority to elect a leader, so at least 3; Cluster splits 16,384 slots, and multi-key commands need one slot.
- Valkey is a BSD fork of Redis 7.2.4 with the same protocol; differences are only in new features.

**Read on if:** you're about to use Redis for sessions, queues or locks.
:::

::::sheet
### RDB, AOF and hybrid
Redis lives in RAM, so it needs **persistence**. RDB snapshots the whole dataset, **AOF** logs every write, hybrid combines both (default since 5.0).

| Mode | Max loss when the machine dies |
| --- | --- |
| RDB | Everything since the last snapshot |
| AOF `everysec` (default) | ~1 second |
| AOF `always` | Almost nothing |
| Hybrid | Like AOF, loads fast like RDB |

### Fork and copy-on-write
`BGSAVE` calls **`fork()`**: the child writes the snapshot while the parent keeps serving. Pages the parent modifies after the fork get copied (**copy-on-write**); worst case, memory nearly doubles.

```mermaid
flowchart TD
  M["Main process"] -->|fork| C["Child process"]
  M --> W["New writes: pages copied"]
  C --> F["dump.rdb.tmp"]
  F -->|"atomic rename"| R["dump.rdb"]
```

### Asynchronous replication
The master replies **"OK" before** replicas get the command. If it dies right then, the write is lost when a replica takes over.

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Master
  participant R as Replica
  C->>M: SET order:1 paid
  M-->>C: OK
  Note over M: dies before sending
  C->>R: GET order:1
  R-->>C: nil
```

### Sentinel's automatic failover
Separate processes watch the master. A **quorum** marks it down, but electing a leader needs a **majority**, so run at least 3 sentinels.

- SDOWN: one sentinel sees the master silent
- ODOWN: a quorum agrees the master is down
- The leader promotes the best replica
- Clients ask a sentinel for the current master

### Redis Cluster
The keyspace is split into **16,384 slots** by `CRC16(key) mod 16384`; each master owns a set of slots. Multi-key commands only work within one slot.

| Concept | Meaning |
| --- | --- |
| `MOVED` | Slot moved for good, update the map |
| `ASK` | Slot mid-migration, this request only |
| Hash tag `{34}` | Only the braced part is hashed |
| `CROSSSLOT` | Error when keys span slots |

### Remember
- Pure cache: no persistence; durable: AOF `everysec` + hybrid.
- `WAIT` and `min-replicas-to-write` only narrow the loss window.
- Fits one machine: Sentinel is usually enough; beyond that, Cluster.
- No mode makes Redis lossless.
### Interview points
- RDB vs AOF? → Periodic snapshot vs a log of every write.
- Why 3 sentinels? → Leader election needs a majority of live sentinels.
- MOVED vs ASK? → Moved for good, update map; ASK just once.
### Common mistakes
- `fork()` on a 50 GB instance: hundreds of ms stall, possible OOM.
- Reading from replicas for read-your-writes: stale data.
- `MGET` on keys in different slots without a hash tag.
::::

## 1. The problem

A 3 GB Redis holds sessions and carts: one master, two replicas, three sentinels. At 14:02 the master's machine loses power; 40 seconds later a replica takes over. 1,200 carts that had just received "OK" are gone, and the application logs show no errors.

## 2. Key idea

Redis answers from RAM, **then** ships the command to disk and to replicas; anything inside that delay is lost when the machine dies. **RDB** is a photo of the whole room, **AOF** a diary of every action; a **replica** copies the diary but always lags a few lines.

| What can be lost | Lost when | Narrow it with |
| --- | --- | --- |
| Everything since the last RDB snapshot (minutes) | the process or machine dies, RDB only | turn on AOF |
| Whatever wasn't `fsync`ed (~1 second with `everysec`) | the whole machine dies; a process crash loses nothing | `appendfsync always` (slow) |
| Commands not yet on a replica | the master dies and a replica takes over | `WAIT`, `min-replicas-to-write` |

### 2.1 What to choose?

Ask: can it be rebuilt if lost (persistence), and does it fit on one machine (Sentinel or Cluster)?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| No persistence | pure caches you can reload from the DB | sessions, locks, queues |
| RDB | losing minutes is fine: leaderboards, statistics | you need under 1 second of loss |
| AOF `everysec` + hybrid | sessions, queues, locks, quota counters | no write may ever be lost: use a database |
| **Sentinel** (3 nodes, quorum 2) | fits one machine, needs automatic failover | outgrows one node |
| **Cluster** | outgrows one node, or needs fast `fork()` on small shards | arbitrary multi-key commands |

**Cluster** splits the keyspace into 16,384 hash slots (`CRC16(key) mod 16384`), each master holding a share and failing over without Sentinel. Multi-key commands must hit one slot: use a **hash tag** `{34}`. Clients like Lettuce handle `MOVED` and `ASK` redirects.

## 3. In Java

```java
// application.yml (Spring Boot, Lettuce):
//   spring.data.redis.sentinel.master: mymaster
//   spring.data.redis.sentinel.nodes: s1:26379,s2:26379,s3:26379
// Lettuce asks the sentinels for the current master and switches on failover.

@Bean
LettuceClientConfigurationBuilderCustomizer readFrom() {
    // Read replicas for catalogues and leaderboards; NOT for read-your-writes
    return builder -> builder.readFrom(ReadFrom.REPLICA_PREFERRED);
}

// Important writes: wait for at least 1 replica, up to 100 ms
void markPaid(RedisCommands<String, String> redis, String orderId) {
    redis.set("order:" + orderId, "paid");
    long acked = redis.waitForReplication(1, 100);
    if (acked < 1) log.warn("order {} not yet on a replica", orderId); // can still be lost
}

// Cluster: one user's keys share a slot thanks to a hash tag
String profile = "user_profile:{34}", session = "user_session:{34}";
```

Other languages: Go `go-redis` has `NewFailoverClient` and `NewClusterClient`; Node.js `ioredis` takes `sentinels` or `new Redis.Cluster`.

::::deep[fork, AOF blocking the main thread, the backlog and Sentinel]
- **`fork()`** for `BGSAVE` and AOF rewrites copies the page table on the main thread, about 10–20 ms per GB: a 50 GB instance stalls for hundreds of ms. Copy-on-write can nearly double memory in the worst case; with `maxmemory` close to RAM, the OOM killer may kill Redis. Disable Transparent Huge Pages, leave 30–50% RAM free, watch `latest_fork_usec`.
- **AOF `everysec` on a slow disk**: if the previous `fsync` hasn't finished after 2 seconds, the main thread waits on the next `write()`; the log says "Asynchronous AOF fsync is taking too long". Put AOF on its own disk, alert on `aof_delayed_fsync`.
- **Replication**: replicas sync with `PSYNC`; short disconnects resume from the **backlog** (default `repl-backlog-size 1mb`), falling too far behind means a full sync (the master `fork()`s and ships the whole dataset). At 5 MB/s of writes, a 1 MB backlog holds just 0.2 seconds.
- **Sentinel**: one sentinel seeing the master silent marks SDOWN; `quorum` agreeing marks ODOWN; electing a leader needs a **majority** of live sentinels, so 2 sentinels can't fail over when a machine is lost.
- **A master without persistence that auto-restarts** (systemd `Restart=always`): it comes back with an empty dataset before the sentinels mark it dead, and the replicas sync to it and **wipe** their own data.
- **Redis 8** moved full sync to two parallel channels; **Valkey 8+** has dual-channel replication. Redis 8.4 and Valkey 9.0 both migrate slots atomically.
::::

## 4. Working with AI

**Delegate to AI:** docker-compose setups for Sentinel or Cluster to rehearse failover, scripts that measure `latest_fork_usec`, Lettuce configuration.

**Check yourself:**

- [ ] Persistence matches the role: caches, sessions and queues don't share an instance.
- [ ] At least 3 sentinels on 3 machines; no persistence-less master that auto-restarts.
- [ ] `repl-backlog-size` ≥ write rate per second × the expected disconnect time.
- [ ] Replica reads aren't used for read-your-writes.

## 5. Exercises

### Exercise 1: Review a "fully HA, no lost sessions" setup

Two machines, each with one Redis and one sentinel: `sentinel monitor mymaster 10.0.0.1 6379 1`. The master sets `save ""` and `appendonly no` "since the replica has the data", with systemd `Restart=always`. Find the bugs, how to prove them, and the fix.

::::deep[Solution to Exercise 1]
- **Two sentinels**: quorum 1 can mark ODOWN, but electing a leader needs a majority of live sentinels. Losing the master's machine also loses one sentinel, leaving 1 of 2: no failover. A network split between the machines does the same.
- **No persistence + auto-restart on the master**: Redis dies, systemd brings it back empty, the replicas sync to it and wipe their data.
- **Proof**: docker-compose, write 10,000 sessions, `kill -9` the master and let it restart, count `DBSIZE` on the replica after 5 seconds. Power off the master's machine to see that no failover happens.
- **Fix**: 3 sentinels on 3 machines, quorum 2; AOF `everysec` + hybrid on the master; add `min-replicas-to-write 1`.
::::

### Exercise 2: Choose for three Redis instances

(a) An 8 GB flight-search cache. (b) Sessions for 2 million users, 3 GB, losing them means logging in again. (c) 10-minute seat holds, 200 MB, losing them can double-sell a seat. AI proposes "one 6-node Cluster for all three, `appendfsync always`". What's wrong, and what do you choose?

::::deep[Solution to Exercise 2]
- It mixes three roles: the cache's eviction pushes sessions out too; `always` slows every command and still loses writes on failover; 11 GB fits one machine, so Cluster isn't needed yet.
- **(a) Cache**: no persistence or sparse RDB, `allkeys-lru`, master + replica; stampede protection on restart.
- **(b) Sessions**: AOF `everysec` + hybrid, `noeviction`, a 3-node Sentinel.
- **(c) Seat holds**: Redis shouldn't be the source of truth. Hold seats in the database with conditional statements; Redis is only a fast front layer.
::::

## Summary

- RDB loses minutes, AOF `everysec` ~1 second; hybrid loads fast and loses little.
- Replication is asynchronous: an "OK" can vanish on failover.
- Sentinel needs at least 3; Cluster has 16,384 slots and multi-key commands need hash tags.
- `fork()` on a big instance blocks the main thread; keep instances moderate.
- Data that mustn't be lost belongs in a database, not Redis.

Next: [Part 3: Choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te).

## Useful phrases for interviews

- "RDB takes a point-in-time snapshot in a forked child, so you can lose everything since the last snapshot."
- "With AOF everysec, losing the process is fine; losing the whole machine loses about one second of writes."
- "fork itself blocks the main thread while it copies the page table, and copy-on-write inflates memory under heavy writes."
- "Replication is asynchronous, so a write acknowledged by the master can disappear on failover."
- "WAIT and min-replicas-to-write narrow the window of data loss, but they don't make Redis strongly consistent."
- "A bigger replication backlog turns a full resync into a partial one when the network flaps."
- "The quorum only marks the master as down; electing a leader to run the failover needs a majority of sentinels."
- "Every key maps to one of 16,384 hash slots, and a MOVED redirect tells the client to refresh its slot map."
- "We use a hash tag per user so multi-key commands work, but never a tag as coarse as a whole tenant."
- "If the data fits on one node, I'd start with Sentinel and only move to Cluster when writes or memory outgrow it."
