---
title: "Redis: persistence, replication, Sentinel and Cluster"
description: "How Redis keeps data across restarts with RDB, AOF or both; what asynchronous replication loses on failover; how Sentinel elects a new master; how Cluster splits data into 16,384 hash slots, redirects with MOVED/ASK and restricts multi-key commands. Plus how to choose a deployment mode."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [redis-persistence, aof, rdb, redis-replication, redis-sentinel, redis-cluster]
---

> **Redis** series: [1. Redis internals: why it is fast](/en/posts/redis-ben-trong-vi-sao-nhanh) · **2. Persistence, replication, Sentinel and Cluster** · [3. Choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te)

Redis runs in RAM, so it has to answer three questions: **what survives a restart** (persistence), **what happens when the machine dies** (replication, failover), and **how to split once one machine isn't enough** (Cluster). Read [part 1](/en/posts/redis-ben-trong-vi-sao-nhanh) first if the single-threaded event loop and the role of `fork()` aren't clear yet.

:::summary
- RDB = a full snapshot via `fork()`: fast to reload, but you lose every change since the last snapshot.
- AOF `everysec` (the default) loses at most ~1 second when **the whole machine** dies; a dead process loses nothing already `write()`-ten.
- Hybrid (default since 5.0): an RDB-format base plus an AOF tail, fast to load and loses little.
- Replication is **asynchronous**: an "OK" can still vanish on failover; `WAIT`, `min-replicas-to-write` only narrow the risk.
- Sentinel: a quorum marks the master down, electing a leader needs a **majority**, so run at least 3 sentinels.
- Cluster: 16,384 slots, `CRC16(key) mod 16384`; multi-key commands need one slot, grouped with a hash tag `{...}`.
- #1 trap: `fork()` on a large instance blocks the main thread for hundreds of ms and can trigger the OOM killer. No mode makes Redis a lossless store.

**Picture it:** RDB is a photo of the whole room, AOF is a diary of every action; a replica is someone copying the diary, but always a few lines behind.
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

## 1. Persistence: RDB, AOF and hybrid

**Key idea:** RDB snapshots the whole dataset periodically (loses minutes), AOF logs every command (loses ~1 second), hybrid combines both; choose by the role Redis plays.

### 1.1. RDB: a full snapshot

`BGSAVE` calls `fork()` so a child process writes the snapshot while the parent keeps accepting commands; `SAVE` **blocks every command**, so it's almost never used.

```mermaid
flowchart LR
  M[Main process] -->|fork| C[Child process]
  M -->|keeps accepting writes| MEM[Modified memory pages get copied]
  C -->|reads the memory snapshot taken at fork| F[dump.rdb.tmp]
  F -->|atomic rename| R[dump.rdb]
```

**Copy-on-write**: only pages the parent modifies after the fork get copied; in the worst case memory nearly doubles. Fast to reload, but **you lose every change since the last snapshot**.

:::pitfall[`fork()` on a large instance blocks the main thread, and copy-on-write can trigger the OOM killer]{level=senior}
`fork()` copies the page table on the main thread, around 10–20 ms per GB: a 50 GB instance stalls for hundreds of ms; with `maxmemory` close to the machine's RAM, the OOM killer may kill Redis. Monitor `latest_fork_usec`, disable Transparent Huge Pages, leave 30–50% of RAM free.
:::

::::deep[The save schedule, RDB's strengths and taming fork]
- `SAVE`: the main thread writes the file itself until it finishes; not for production. Automatic snapshots follow `save`, the Redis 7 default being `save 3600 1 300 100 60 10000`: snapshot on ≥1 change in 1 hour, 100 in 5 minutes, or 10,000 in 1 minute.
- `BGSAVE`: the child writes the snapshot from its copy of memory. Parent and child share memory pages; the more writes during a snapshot, the more memory grows. RDB can lose several minutes of data.
- `fork()` copies the page table.
- RDB's strengths: compact files, a sequential read on reload with no replaying of commands, handy for backups and moving data.
- 10–20 ms per GB is the figure on a virtual machine; the stall happens on every `BGSAVE` or AOF rewrite. While the child writes, every page the parent modifies gets copied.
- `latest_fork_usec` is in `INFO persistence`. Transparent Huge Pages make copy-on-write copy whole 2 MB pages. Keep each instance moderately sized (a few tens of GB or less).
::::

### 1.2. AOF: logging every command

AOF (append-only file) logs every write command, **execute first, log afterwards**; `appendfsync` decides how much you lose.

```mermaid
flowchart LR
  CMD[Write command] --> EXE[Run in memory]
  EXE --> BUF[AOF buffer]
  BUF -->|write before replying in the next loop| OS[OS page cache]
  OS -->|fsync per appendfsync| DISK[(Disk)]
```

| `appendfsync` | Maximum loss when the machine dies |
| --- | --- |
| `always` | Almost nothing (a few commands from the current iteration) |
| `everysec` (default) | ~1 second, up to 2 seconds if the disk is slow |
| `no` | Tens of seconds |

If the process dies, data already `write()`-ten survives in the page cache; only when **the whole machine dies** is the un-`fsync`-ed part lost.

::::deep[Why log after executing, AOF rewrite, multi-part AOF and when a slow disk blocks the main thread]
- AOF is a file you only ever add to the end of. `always`: fsync after every event loop iteration that had writes. `everysec`: fsync once per second on a background thread. `no`: let the OS flush on its own (often ~30 seconds on Linux).
- The Redis process dies (killed, crashed): the OS still flushes the page cache. The whole machine dies: power loss, kernel panic.
- AOF's cons: larger files than RDB, slower reloads (commands are replayed), and `always` or a congested disk can slow down the main thread.

Logging **after** execution has two benefits: no need to validate a command's syntax first (a bad command is rejected when it runs, so it never reaches the log), and logging doesn't slow down the command itself. The cost: if Redis dies between running a command and logging it, that command is lost.

The AOF keeps growing, so Redis **rewrites** it periodically (`BGREWRITEAOF`, triggered automatically by `auto-aof-rewrite-percentage 100` and `auto-aof-rewrite-min-size 64mb`): a child process writes the current state as the fewest possible commands (1,000 `INCR`s become a single `SET`).

Since Redis 7 the AOF is **multi-part**: a base file, incr files and a manifest, inside the `appendonlydir` directory. A rewrite only creates a new base and opens a new incr file, and no longer has to keep a rewrite buffer in memory as before.

:::pitfall[A slow disk makes AOF `everysec` block the main thread, not just lose 1 second of data]{level=senior}
With `everysec`, `fsync` runs on a background thread. But if the previous `fsync` still hasn't finished after 2 seconds (a congested disk, the same disk as an AOF rewrite or a backup), the main thread **waits** on the next `write()`, and the log says "Asynchronous AOF fsync is taking too long (disk is busy?)". At that point the latency of every command spikes.

Put the AOF on a dedicated disk, consider `no-appendfsync-on-rewrite yes` (accepting more loss while a rewrite is running), and alert on `aof_delayed_fsync` in `INFO persistence`.
:::
::::

### 1.3. Hybrid: RDB at the head, AOF at the tail

When the AOF is rewritten, the base is written in **RDB format** and new commands are appended in AOF format (`aof-use-rdb-preamble`, on by default since 5.0).

:::tradeoff[Choose the persistence mode based on Redis's role]{level=senior}
- **Pure cache**: turn both off (`save ""`, `appendonly no`) or keep infrequent RDB snapshots.
- **Losing a few minutes is acceptable**: RDB.
- **Needs durability** (sessions, queues, locks): AOF `everysec` + hybrid, plus RDB for backups.
- **Not a single write may be lost**: Redis is the wrong tool, since replication is still asynchronous (section 2).
:::

::::deep[Hybrid's downsides and each role in detail]
- `aof-use-rdb-preamble` arrived in Redis 4.0. It loads almost as fast as RDB and loses as little as AOF. On startup Redis loads the RDB part, then replays the remaining commands. The downsides: the file is no longer human-readable (the head is binary), and Redis before 4.0 can't read it; the second hardly matters today.
- Pure cache: reload from the database if lost; infrequent RDB so a restart doesn't start with a "cold cache". Losing minutes is fine for recomputable leaderboards, statistics. Durability also covers rate-limit counters; RDB snapshots go to off-site backups; at most ~1 second lost when the whole machine dies.
- Not a single write may be lost: even with `appendfsync always`, a failover can lose data. Use a database with synchronous commits, or MemoryDB (which writes a multi-AZ log before replying).
::::

## 2. Replication

**Key idea:** the master streams writes **asynchronously** to replicas: you gain read scaling and a hot standby, and in exchange may lose writes on failover.

### 2.1. How it works

A replica syncs with `PSYNC`: the first time or when far behind it gets a full sync (a whole RDB), after a short disconnect a partial sync from the backlog. Failing over is the job of Sentinel or Cluster.

::::deep[PSYNC steps, full sync, partial sync and the 1 MB backlog trap]
1. The replica (formerly called a slave, renamed in 5.0) connects and sends `PSYNC <replid> <offset>`.
2. The first time, or when too far behind: a **full sync**. The master produces an RDB and sends it, buffering new commands meanwhile and sending them once the replica has loaded the snapshot. Since Redis 7, `repl-diskless-sync yes` is the default: streamed straight over the socket, no file written.
3. After that the master **streams every write command**, asynchronously.
4. After a short disconnect: a **partial sync**. The **replication backlog** — a ring buffer of the most recent commands (`repl-backlog-size 1mb` by default). If the replica's offset is still inside it, only the missing part is sent.

:::pitfall[The default 1 MB replication backlog forces a full resync every time the network flaps]{level=senior}
At 5 MB/s of writes, a 1 MB backlog only holds 0.2 seconds of commands. A replica that loses its connection for 1 second falls out of the backlog and needs a full sync: the master calls `fork()`, ships the entire dataset over the network, and the replica drops its old data and reloads.

If the commands accumulated during the full sync exceed `client-output-buffer-limit replica` (256 MB / 64 MB over 60 seconds by default), the master drops the connection and the full sync starts over, never finishing. Set `repl-backlog-size` = write rate per second × seconds of disconnection you want to tolerate (often hundreds of MB), and raise the replica buffer limit.
:::
::::

### 2.2. Asynchronous means data can be lost

The master replies "OK" **before** the replica receives the command; if the master dies right then, the write is gone even though the client saw it succeed.

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Master
  participant R as Replica
  C->>M: SET order:1 paid
  M-->>C: OK
  Note over M: master dies before sending the command
  Note over R: replica is elected as the new master
  C->>R: GET order:1
  R-->>C: nil
```

Two tools reduce the risk rather than remove it:

| Tool | What it does |
| --- | --- |
| `WAIT numreplicas timeout` | Blocks until at least N replicas have received the writes (not necessarily fsynced) |
| `min-replicas-to-write N` + `min-replicas-max-lag S` | The master **refuses writes** if fewer than N replicas lag ≤ S seconds |

::::deep[The limits of WAIT and min-replicas]
- `WAIT` makes a write "nearly synchronous": the client blocks until the previous writes are acknowledged by N replicas. On timeout the write has still been applied on the master.
- `min-replicas-to-write` bounds the window of lost writes when the master is isolated (**split brain**: two nodes both believing they are the master).
::::

### 2.3. Reading from replicas

Replicas may be a few ms to a few seconds behind: fine for product catalogues, leaderboards; wrong for **read-your-writes** (reading back what you just wrote). In Lettuce you choose with `ReadFrom.REPLICA_PREFERRED` or `ReadFrom.UPSTREAM`.

## 3. Sentinel: automatic failover

**Key idea:** separate processes (usually 3 or 5, on different machines) monitor the master, promote a replica when it dies, and tell clients where the current master is.

| Step | What happens |
| --- | --- |
| **SDOWN** | A sentinel gets no `PING` reply for `down-after-milliseconds` |
| **ODOWN** | A **quorum** agrees the master is down |
| Electing a **leader** | Needs an absolute majority (Raft-style); the leader promotes the best replica |
| Service discovery | Clients ask `SENTINEL get-master-addr-by-name mymaster` |

```mermaid
flowchart TB
  S1[Sentinel 1] -.monitors.-> M[Master]
  S2[Sentinel 2] -.monitors.-> M
  S3[Sentinel 3] -.monitors.-> M
  M -->|replication| R1[Replica 1]
  M -->|replication| R2[Replica 2]
  APP[Application] -->|asks for the current master| S1
  APP -->|reads, writes| M
```

A new master is up within seconds to tens of seconds; every write still goes to **a single master**.

:::pitfall[Two sentinels are never enough for a safe failover]{level=senior}
Electing a leader needs a **majority** of live sentinels, not just the quorum: with 2 sentinels, losing one machine leaves 1/2, so no failover. Run at least 3 sentinels on 3 independent machines; `min-replicas-to-write 1` makes an isolated old master stop accepting writes.
:::

::::deep[SDOWN, ODOWN, which replica the leader promotes, and the isolated old master]
- SDOWN is subjectively down ("I think it's dead"), ODOWN is objectively down. Lettuce and Jedis support service discovery out of the box and switch automatically on failover.
- Clients don't hard-code the master. Other cons of Sentinel: still asynchronous (a failover can lose writes), more processes to operate, neither writes nor capacity scale. No failover, exactly when you need it most.
- Priority order when choosing a replica: `replica-priority`, then the largest replication offset (the freshest data), then the smallest run ID. The leader sends `REPLICAOF NO ONE` to the chosen replica, then reconfigures the remaining replicas to follow the new master.
- The lost machine is often the very one running the master and one sentinel. The 3 machines can be 3 availability zones.
- An old master cut off from the network but still alive keeps accepting writes from clients on its side, and those writes are lost when it rejoins as a replica.
::::

## 4. Redis Cluster: spreading data over several masters

**Key idea:** the keyspace is split across several masters, each with replicas, failing over without Sentinel; in exchange, multi-key commands need every key in the same slot.

### 4.1. Hash slots

There are **16,384 hash slots**; a key belongs to slot `CRC16(key) mod 16384`, and each master owns a set of slots.

```mermaid
flowchart TB
  K1["CRC16(key2) mod 16384 = 4998"] --> M1["Master 1: slots 0-5460"]
  K2["CRC16(key1) mod 16384 = 9189"] --> M2["Master 2: slots 5461-10922"]
  K3["CRC16(foo) mod 16384 = 12182"] --> M3["Master 3: slots 10923-16383"]
  M1 --> S1[Replica 1]
  M2 --> S2[Replica 2]
  M3 --> S3[Replica 3]
```

Nodes exchange state over the **cluster bus** (data port + 10000) using **gossip**; when a master stays silent past `cluster-node-timeout`, one of its replicas takes over.

::::deep[Gossip, why 16,384 slots, and why slots instead of consistent hashing]
A majority of masters must see the master as silent before its replica stands for election. **Gossip**: each node tells a few others who is alive and who owns which slots, and the news spreads through the cluster.

**Why 16,384 and not 65,536** (CRC16 yields up to 65,536 values)? Every heartbeat packet carries a bitmap of the sender's slots: 16,384 bits = 2 KB, 65,536 bits = 8 KB, too heavy for packets sent constantly. Cluster is designed for at most ~1,000 masters, for which 16,384 slots is fine-grained enough.

**Why slots and not consistent hashing?** Slots let you **move individual slots** explicitly (resharding, rebalancing), and "which slot lives where" is a small table that every node and client can cache.
::::

### 4.2. How the client finds the right node: MOVED and ASK

A node that doesn't own the slot answers with a redirect:

| Reply | Meaning | What the client does |
| --- | --- | --- |
| `-MOVED 3999 10.0.0.2:6379` | The slot has moved for good | **Updates its slot table** and retries |
| `-ASK 3999 10.0.0.3:6379` | The slot is mid-migration | Sends `ASKING` then the command to the new node **once** |

Lettuce and Jedis `JedisCluster` load the slot table at startup with `CLUSTER SHARDS`, so they hit the right node from the start.

### 4.3. Multi-key commands and hash tags

`MGET`, `SUNION`, `RENAME`, `MULTI`, Lua only work when every key is in the same slot, otherwise you get `CROSSSLOT Keys in request don't hash to the same slot`. A **hash tag** `{...}` hashes only the part inside the braces: `user_profile:34` (slot 11933) and `user_session:34` (12053) both land in slot 9745 once tagged `{34}`.

::::deep[The slot hash function in Java, and the too-coarse hash tag trap]
A client can send to any node; with `ASK`, this key is already on the new node and the client doesn't update its table. A hash tag is a non-empty `{...}` part; without it the two keys above may sit on two nodes, so `MGET` on both fails. `MULTI` transactions and Lua scripts are limited the same way.

:::pitfall[A hash tag that is too coarse piles all the data into one slot]{level=senior}
A hash tag is for **grouping a few related keys**, not for making multi-key commands convenient. Tagging by something with a huge number of keys (`{tenant:big-customer}`, `{2026-11-18}`) puts millions of keys and all their traffic into **one slot on one node**: that node runs out of memory and gets overloaded while the others sit idle, and a slot can't be split. Choose tags at the level of one entity (one user, one cart, one flight); if you need to group by something large, redesign so you don't need multi-key commands.
:::

I rewrote Redis's hashing function in Java to check it:

```java
static int slot(String key) {
    int open = key.indexOf('{');
    if (open >= 0) {
        int close = key.indexOf('}', open + 1);
        if (close > open + 1) key = key.substring(open + 1, close); // hash only the part inside {}
    }
    return crc16(key.getBytes(StandardCharsets.UTF_8)) & 16383;     // = mod 16384
}
```

```text
crc16("123456789") = 0x31C3     (matches the standard CRC16-XMODEM value in the Redis docs)
foo                  -> 12182
user_profile:34      -> 11933
user_session:34      -> 12053
user_profile:{34}    -> 9745
user_session:{34}    -> 9745
{}user:34            -> 3665    (empty braces: the whole key is hashed)
```
::::

### 4.4. What Cluster doesn't allow

It scales reads, writes and capacity, but there's only database 0 (no `SELECT`), multi-key commands only within one slot, `KEYS`/`SCAN` only per node, and pub/sub is broadcast to every node (since 7.0 there is **sharded pub/sub**, `SPUBLISH`).

::::deep[Other operational limits of Cluster]
- You give up a few features of single-node Redis; transactions and Lua are also limited to one slot; `SPUBLISH` is scoped to a slot.
- To walk the whole keyspace you iterate `SCAN` over every master.
- The client must support cluster mode; some old libraries and proxies don't.
- Still asynchronous (writes lost on failover), more complex operations (resharding, slot rebalancing).
::::

## 5. Choosing a deployment mode

**Key idea:** choose by need rather than defaulting to Cluster: if the data fits on one machine, Sentinel is usually enough.

| Mode | When |
| --- | --- |
| Single node (optionally with RDB) | Dev, secondary caches; no HA |
| Master + replica, manual failover | Hot standby, read scaling, a few minutes of downtime is fine |
| Sentinel | Data fits on one machine (a few tens of GB), automatic failover needed |
| Cluster | Data or write load outgrows one node, or you want `fork()` to be fast |
| Managed (ElastiCache, Memorystore, Azure Cache) | Removes most of the operations work |

::::deep[The detailed trade-off between modes]
Cluster is often recommended by default; I think you should choose by need. How to judge "fits on one machine" (commands per second, the ~32 GB per-instance limit) and where Redis sits among the cache tiers is in [Caching in system design: cache tiers and large-scale counters](/en/posts/cache-nhieu-tang-va-bo-dem-quy-mo-lon).

:::tradeoff[Single node, master-replica, Sentinel or Cluster]{level=senior}
- **Single node** (optionally with RDB): dev, secondary caches where loss doesn't matter. Cheapest, no HA.
- **Master + replica with manual failover**: you want a hot standby and read scaling, and accept a few minutes of downtime while switching by hand.
- **Sentinel**: the data fits on one machine (a few tens of GB), writes fit one command thread, and you need automatic failover. You keep every multi-key command, `SELECT` and arbitrary Lua. Suits most small and medium systems.
- **Cluster**: the data or the write load outgrows one node, or you want small instances so `fork()` is fast. You must design keys with hash tags and accept the multi-key limitations.
- **Managed** (ElastiCache, Memorystore, Azure Cache): removes most of the operations work, but you still need the concepts above to choose a configuration and make sense of incidents.
- No mode turns Redis into a **lossless** store: replication is always asynchronous.
:::
::::

## Exercises

### Exercise 1: choose persistence and a mode for three Redis instances

Task: a booking system has three Redis needs: (a) caching flight search results, 8 GB; (b) login sessions for 2 million users, 3 GB, where a lost session means the user has to log in again; (c) holding seats for 10 minutes before payment, 200 MB, where a loss could lead to the same seat being sold twice. Choose persistence, an HA mode and eviction for each.

::::deep[Solution to Exercise 1]
- **(a) Search cache**: no persistence (or infrequent RDB to avoid a cold cache), `allkeys-lru`, Sentinel or one master + replica. Losing everything only makes the database run hot for a while; add stampede protection for restarts.
- **(b) Sessions**: AOF `everysec` + hybrid, `noeviction` (sessions must not be evicted to make room), Sentinel with 3 nodes. Losing 1 second of new sessions when a machine dies is acceptable (users log in again).
- **(c) Seat holds**: Redis **should not** be the source of truth. Seats must be held in the database with a conditional statement or `SELECT ... FOR UPDATE` (see [concurrent seat holds](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)); Redis only serves as a fast front-line filter or an expiry timer. The reason: an asynchronous failover can lose a seat hold that was just written, and two people buy the same seat. If you still use Redis, give it a separate instance, `noeviction`, AOF, `min-replicas-to-write 1`, and keep the database as the final check.
::::

### Exercise 2: size the backlog

Task: the master writes 8 MB/s of replication commands on average, 20 MB/s at peak. The network between two regions can flap for up to 30 seconds. What should `repl-backlog-size` be?

::::deep[Solution to Exercise 2]
For a partial sync to still work after 30 seconds at peak, you need 20 MB × 30 = 600 MB; with a safety margin, about 1 GB. The backlog is allocated only once on the master (shared by all replicas), so 1 GB is an acceptable cost compared with a full sync of a dataset of tens of GB.

At the same time, raise `client-output-buffer-limit replica` so a full sync (if it still happens) isn't cut off halfway, and track `master_repl_offset` against each replica's offset to alert on lag.
::::

## Remember

- [ ] Say how much RDB, AOF `always`/`everysec`/`no` and hybrid lose when the process dies and when the whole machine dies.
- [ ] `fork()` blocks the main thread and inflates memory; know how to mitigate it.
- [ ] A write acknowledged with "OK" can still vanish on failover; `WAIT`/`min-replicas-to-write` only narrow the risk.
- [ ] You need at least 3 sentinels; a quorum is not a majority.
- [ ] Tell MOVED from ASK, and use hash tags at the level of one entity.
- [ ] Fits on one machine: Sentinel; outgrows it: Cluster.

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
