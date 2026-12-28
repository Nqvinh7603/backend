---
title: "Redis: persistence, replication, Sentinel and Cluster"
description: "The master loses power, a replica takes over 40 seconds later, and 1,200 carts that had already been answered OK are gone. This post follows the places where Redis can lose data, from disk to replica, then chooses between RDB and AOF, Sentinel and Cluster."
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
Redis answers OK when the data is only in the master's RAM; writing it to disk and sending it to replicas come later. If the machine dies in that gap, the write is lost. AOF, `WAIT` and Sentinel make the gap smaller but can't close it, so anything you must not lose belongs in a database.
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
- Why 3 sentinels? → Leader election needs a majority of all sentinels, dead ones included.
- MOVED vs ASK? → Moved for good, update map; ASK just once.
### Common mistakes
- `fork()` on a 50 GB instance: hundreds of ms stall, possible OOM.
- Reading from replicas for read-your-writes: stale data.
- `MGET` on keys in different slots without a hash tag.
::::

Redis holds sessions and carts, about 3 GB, with one master, two replicas and three sentinels. At 14:02 the master's machine loses power. Forty seconds later a replica takes over, just as designed. But 1,200 carts that customers had just updated are gone, even though the application received all 1,200 OKs and logged no errors.

## OK goes out before the replica knows

The master changes the data in RAM, answers the client, and only then sends the command to its replicas. A replica is usually a few milliseconds behind, and much more when the network is congested. Whenever the master dies, the commands still on their way die with it, and the replica takes over with whatever it had received.

For a write that matters, wait a little longer for a replica to confirm:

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

`WAIT` tells you whether the write arrived; it can't undo the write if it didn't. Add `min-replicas-to-write 1` so the master stops accepting writes when no replica is keeping up. Both make the risky window narrower. For money or orders, write to the database first.

The `readFrom` setting above allows reads from replicas. That is fine for catalogues and leaderboards. A page the customer looks at right after editing should read from the master, or they will see the old version.

## What is left when the machine comes back

There are two ways to write to disk. RDB takes a full snapshot on a schedule. It loads fast, but everything between the last snapshot and the crash is gone. AOF appends each command to a file, and with `appendfsync everysec` you lose about one second at most when the whole machine dies. By default the base of the AOF is an RDB copy with newer commands following it, so loading is fast too.

If an instance is only a cache and can be refilled from the database, I turn both off. Sessions, queues and quota counters get AOF with `everysec`. Some people choose `always` to be safe, and every write becomes much slower while the loss during a failover stays exactly the same.

The cost of snapshots is in `fork()`. Redis creates a child process to write the file, and creating it blocks the main thread for roughly 10 to 20 ms per GB. A 50 GB instance freezes for hundreds of milliseconds. While the child is writing, every memory page that changes has to be copied, so leave 30 to 50% of RAM free and keep an eye on `latest_fork_usec`.

## Sentinel needs more than half

Sentinels are processes that watch the master from outside. When enough of them to meet the configured quorum agree the master is dead, they elect one sentinel to promote a replica. That election needs more than half of all sentinels, including any that died with their machine. With two sentinels, losing one means you never get there, so run three, on three different machines.

One setup looks harmless and wipes everything: a master with persistence off that systemd restarts automatically. It dies and is back within a second with empty memory, before the sentinels notice. The replicas connect, synchronise, and delete their own good copies.

## When one machine can't hold it

While the data fits on one machine, Sentinel is enough and easier to run. Beyond that, use Cluster. It divides keys into 16,384 hash slots, gives each master a share, and promotes replicas by itself without Sentinel.

In return, a command that uses several keys only works when they are in the same slot. The part in braces decides the slot, so `user_profile:{34}` and `user_session:{34}` always sit together. If a key isn't on the node you asked, Redis answers `MOVED` or `ASK`, and Lettuce handles that for you. Valkey works the same way here, with the same protocol and the same number of slots.

## Exercises

### Exercise 1: "Full HA, sessions never lost"

Two machines, each with one Redis and one sentinel, and `sentinel monitor mymaster 10.0.0.1 6379 1`. The master has `save ""` and `appendonly no` "because the replica already has the data", and systemd uses `Restart=always`. What breaks, how do you prove it, and how do you fix it?

::::deep[Solution to Exercise 1]
Quorum 1 lets a single sentinel declare the master dead, but electing the one that runs the failover needs more than half of two, which means both. Losing the master's machine also takes a sentinel with it, so no failover happens. A network cut between the two machines has the same effect.

A master that doesn't write to disk comes back empty, and the replica synchronises and loses everything.

To prove it, build this with docker-compose, write 10,000 sessions, `kill -9` the master so it restarts by itself, and count `DBSIZE` on the replica 5 seconds later. Then shut the master's machine down completely and see that nobody takes over.

The fix: three sentinels on three machines with quorum 2, AOF `everysec` on the master, plus `min-replicas-to-write 1`.
::::

### Exercise 2: Three jobs, three setups

(a) A cache of flight search results, 8 GB. (b) Sessions for 2 million users, 3 GB; if lost, they log in again. (c) Seat holds for 10 minutes, 200 MB; if lost, a seat may be sold twice. AI suggests "one 6-node Cluster for all three, `appendfsync always`". What do you choose?

::::deep[Solution to Exercise 2]
Put together, a full memory means the cache pushes sessions out too. `always` slows every write and still loses data on failover. All three add up to 11 GB, which one machine can hold, so there is no need for Cluster yet.

(a) No disk writes, `allkeys-lru`, one master and one replica. Plan ahead for a restart with an empty cache, because every search will then go straight to the database.

(b) AOF `everysec`, `noeviction`, three sentinels.

(c) Hold seats with a conditional statement in the database. Redis only stands in front to turn away people clicking on seats that are already taken.
::::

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
