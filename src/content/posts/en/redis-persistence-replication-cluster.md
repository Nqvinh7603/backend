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
### RDB, AOF and hybrid for writing data to disk
Redis keeps data in RAM, so it needs **persistence**. RDB snapshots the dataset, AOF logs every write, and hybrid combines both (default since 5.0).

| Mode | Max loss when the machine dies |
| --- | --- |
| RDB | Everything since the last snapshot |
| AOF `everysec` (default) | About 1 second |
| AOF `always` | Almost nothing |
| Hybrid | Like AOF, loads fast like RDB |

### BGSAVE uses fork() and copy-on-write
`BGSAVE` calls `fork()` so a child process writes the snapshot. Pages changed after that are copied (**copy-on-write**), so memory can nearly double.

```mermaid
flowchart TD
  M["Main process"] -->|fork| C["Child process"]
  M --> W["New writes: pages copied"]
  C --> F["dump.rdb.tmp"]
  F -->|"atomic rename"| R["dump.rdb"]
```

### Asynchronous replication can lose writes
The master replies OK before replicas receive the command. If it dies at that moment, the write is lost.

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

### Sentinel fails over automatically when the master dies
Sentinels watch the master. A **quorum** marks it down, but electing a leader needs more than half of all sentinels, so run at least 3.

- SDOWN: one sentinel gets no answer from the master
- ODOWN: a quorum agrees the master is down
- The leader promotes the most suitable replica to master
- Clients ask a sentinel for the current master

### Redis Cluster splits data by hash slot
Each key belongs to one of 16,384 **hash slots** by `CRC16(key) mod 16384`. Multi-key commands only work when the keys share a slot.

| Concept | Meaning |
| --- | --- |
| `MOVED` | Slot moved for good, update the slot map |
| `ASK` | Slot is being moved, redirect this request only |
| Hash tag `{34}` | Only the part in braces is hashed |
| `CROSSSLOT` | Error when keys are in different slots |

### Remember
- For a pure cache, turn persistence off; for durability, use AOF `everysec`.
- `WAIT` and `min-replicas-to-write` only reduce lost writes.
- Use Sentinel if the data fits on one machine, Cluster if it doesn't.
- No mode makes Redis lossless.
### Interview points
- How do RDB and AOF differ? → RDB takes periodic snapshots, AOF logs every write.
- Why 3 sentinels? → Electing a leader needs more than half of all sentinels.
- How do `MOVED` and `ASK` differ? → `MOVED` is permanent, `ASK` is for one request.
### Common mistakes
- Calling `fork()` on a 50 GB instance, which stalls Redis for hundreds of ms.
- Reading from a replica right after a write and seeing old data.
- Calling `MGET` on keys in different slots without a hash tag.
::::

Redis holds sessions and carts, with one master, two replicas and three sentinels. At 14:02 the master's machine loses power, and forty seconds later a replica takes over, just as designed. But 1,200 carts that customers had just updated are gone, even though the application received all 1,200 OKs and logged no errors.

## Asynchronous replication loses writes already answered OK

**The master answers OK before sending the command to its replicas, so if it dies then, a write the client saw as OK is lost.**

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

| Setting | What it does | Limit |
| --- | --- | --- |
| `WAIT` | Tells you whether the write reached a replica | Can't undo one that didn't |
| `min-replicas-to-write 1` | The master stops accepting writes when no replica keeps up | Only narrows the risky window |
| `readFrom` a replica | Serves catalogues, leaderboards | A page the customer just edited must read from the master |

For money or orders, write to the database first.

## RDB and AOF: what data is left after Redis restarts

**RDB loses everything since the last snapshot. AOF with `everysec` loses about one second at most when the whole machine dies.**

| Data in Redis | Setting |
| --- | --- |
| Only a cache, refillable from the database | Turn both off |
| Sessions, queues, quota counters | AOF `everysec` |

RDB takes full snapshots on a schedule. AOF appends each command to a base that is an RDB copy by default, so it loads fast too. With `always`, writes are much slower and a failover still loses some.

The expensive part of a snapshot is `fork()`, which creates the child process that writes the file:

- It blocks the main thread for roughly 10 to 20 ms per GB, so a 50 GB instance can stop for hundreds of milliseconds.
- Memory pages that change meanwhile are copied, so leave 30 to 50% of RAM free and monitor `latest_fork_usec`.

## Sentinel needs at least three processes to fail over

**Electing the sentinel that runs a failover needs more than half of them all, dead ones included, so run three on three machines.**

1. Enough sentinels to meet the configured quorum agree the master is dead.
2. The sentinels elect one of themselves. With two and one lost, there are never enough votes.
3. The elected one promotes a replica to master.

Don't let systemd restart a master that has persistence off. It is back with empty memory before the sentinels notice, and the replicas synchronise and delete their good copies.

## Redis Cluster splits data across machines by hash slot

**While the data fits on one machine, use Sentinel. Cluster holds more but limits commands that use several keys.**

| | Sentinel | Cluster |
| --- | --- | --- |
| Data | Fits on one machine | Divided into 16,384 hash slots, each master holds a share |
| Failover | Done by Sentinel | Promotes replicas by itself |
| Multi-key commands | Work normally | Only when the keys share a slot |

The part in braces decides the slot, so `user_profile:{34}` and `user_session:{34}` always sit together. Ask the wrong node and Redis answers `MOVED` or `ASK`, which Lettuce handles.

## Exercises

### Exercise 1: Two sentinels and a master without persistence

Two machines, each with one Redis and one sentinel, and `sentinel monitor mymaster 10.0.0.1 6379 1`. The master has `save ""` and `appendonly no` "because the replica already has the data", and systemd uses `Restart=always`. What breaks, how do you prove it, and how do you fix it?

::::deep[Solution to Exercise 1]
Quorum 1 lets a single sentinel declare the master dead, but electing the one that runs the failover needs more than half of two, which means both. Losing the master's machine also takes a sentinel with it, so no failover happens. A network cut between the two machines has the same effect.

A master that doesn't write to disk comes back empty, and the replica synchronises and loses everything.

To prove it, build this with docker-compose, write 10,000 sessions, `kill -9` the master so it restarts by itself, and count `DBSIZE` on the replica 5 seconds later. Then shut the master's machine down completely and see that nobody takes over.

The fix: three sentinels on three machines with quorum 2, AOF `everysec` on the master, plus `min-replicas-to-write 1`.
::::

### Exercise 2: Persistence and HA for cache, sessions and seat holds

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
