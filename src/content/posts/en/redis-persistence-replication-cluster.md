---
title: "Redis: persistence, replication, Sentinel and Cluster"
description: "How Redis keeps data across restarts with RDB, AOF or both; what asynchronous replication loses on failover; how Sentinel elects a new master; how Cluster splits data into 16,384 hash slots, redirects with MOVED/ASK and restricts multi-key commands. Plus how to choose a deployment mode, and where Redis 8 and Valkey differ."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [redis-persistence, aof, rdb, redis-replication, redis-sentinel, redis-cluster]
---

> **Redis** series: [1. Redis internals: why it is fast](/en/posts/redis-ben-trong-vi-sao-nhanh) · **2. Persistence, replication, Sentinel and Cluster** · [3. Choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te)

:::summary
```mermaid
flowchart LR
  W["Write"] --> P["Disk: RDB, AOF"]
  W --> R["Replica: asynchronous"]
  P --> P2["What survives a restart"]
  R --> R2["What a failover loses"]
  R2 --> S["Sentinel or Cluster"]
```

- RDB snapshots the whole dataset via `fork()`: fast to reload, but loses every change since the last snapshot.
- AOF `everysec` (the default) loses at most ~1 second when the whole machine dies; hybrid puts an RDB head before an AOF tail.
- Replication is asynchronous: an "OK" can still vanish on failover; `WAIT`, `min-replicas-to-write` only narrow the risk.
- Sentinel needs a majority to elect a leader, so run at least 3; Cluster has 16,384 slots and multi-key commands need one slot.
- Valkey is a BSD fork of Redis 7.2.4 with the same protocol; Redis 8.4 and Valkey 9.0 both move slots atomically.

**Read on if:** you are about to use Redis for sessions, queues or locks, or must choose between Sentinel and Cluster, Redis and Valkey.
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

## 1. The real problem

A 3 GB Redis holds sessions and carts: one master, two replicas, three sentinels. At 14:02 the master's machine loses power; 40 seconds later a replica takes over. 1,200 carts that had just received "OK" are gone, and the application log shows no error at all.

## 2. Why Redis still loses data

**Key idea:** Redis answers from RAM and only then pushes the write two ways: to disk and to replicas. Each path has a lag; whatever sits in that lag is lost when the machine dies.

Picture it: RDB is a photo of the whole room, AOF is a diary of every action; a replica is someone copying the diary, but always a few lines behind.

```mermaid
flowchart LR
  C["Client"] -->|SET| M["Master: RAM"]
  M -->|"OK right away"| C
  M -->|"write()"| PC["OS page cache"]
  PC -->|"fsync every second"| D[("Disk: AOF")]
  M -->|"asynchronous stream"| R["Replica"]
```

| What can be lost | Lost when | Narrowed by |
| --- | --- | --- |
| Everything since the last RDB snapshot (minutes) | The process or machine dies, RDB only | Turning on AOF |
| The un-`fsync`-ed part (~1 second with `everysec`) | The whole machine dies; a dead process loses nothing | `appendfsync always` (slow) |
| Writes not yet on a replica | The master dies and a replica takes over | `WAIT`, `min-replicas-to-write` |

This isn't specific to Redis: PostgreSQL with asynchronous replicas, Kafka with `acks=1`, MongoDB with `w: 1` all have the same gap on failover.

## 3. Mental model

**Key idea:** ask two questions in order: can the data be rebuilt if lost (pick persistence), then do the data and the write load fit on one machine (pick Sentinel or Cluster).

| Option | Use when | Don't use when |
| --- | --- | --- |
| No persistence | Pure cache, reloadable from the database | Sessions, locks, queues |
| RDB | Losing minutes is fine: leaderboards, statistics | You need to lose under 1 second |
| AOF `everysec` + hybrid | Sessions, queues, locks, rate-limit counters | Not a single write may be lost |
| Sentinel | Fits one machine (tens of GB), automatic failover needed | It outgrows one node |
| Cluster | It outgrows one node, or you need `fork()` to be fast | You need arbitrary multi-key commands |
| Redis as the source of truth | | Money, seat holds, orders: use a database with synchronous commits |

Three rules:

- No mode makes Redis lossless: replication is always asynchronous.
- If it fits on one machine, Sentinel is usually enough; don't default to Cluster.
- Redis or Valkey doesn't change the two answers above; the differences are in section 4.

## 4. In Redis, Valkey and Spring

**Key idea:** server configuration decides how much you lose; Java code only needs to know where the master is, where to read from, and which writes must wait for a replica.

```java
// application.yml (Spring Boot, Lettuce):
//   spring.data.redis.sentinel.master: mymaster
//   spring.data.redis.sentinel.nodes: s1:26379,s2:26379,s3:26379
// Lettuce asks the sentinels for the current master and switches on failover.

@Bean
LettuceClientConfigurationBuilderCustomizer readFrom() {
    // Read replicas for catalogues, leaderboards; NOT for read-your-writes
    return builder -> builder.readFrom(ReadFrom.REPLICA_PREFERRED);
}

// Important write: wait for at least 1 replica, at most 100 ms
void markPaid(RedisCommands<String, String> redis, String orderId) {
    redis.set("order:" + orderId, "paid");
    long acked = redis.waitForReplication(1, 100);
    if (acked < 1) log.warn("order {} not on any replica yet", orderId); // can still be lost
}

// Cluster: one user's keys share a slot thanks to a hash tag
String profile = "user_profile:{34}", session = "user_session:{34}";
```

Other stacks: Go `go-redis` has `NewFailoverClient` (Sentinel) and `NewClusterClient`; Node.js `ioredis` takes `sentinels` or `new Redis.Cluster`; Python `redis-py` has `Sentinel` and `RedisCluster`. These clients all talk to Valkey; Valkey also has its own client, GLIDE.

Redis 8 and Valkey 8/9 share the RDB, AOF, Sentinel and Cluster of 7.2; the differences are in the last fold of this section.

::::deep[RDB: a full snapshot, fork and copy-on-write]
Redis runs in RAM, so it has to answer three questions: **what survives a restart** (persistence), **what happens when the machine dies** (replication, failover), and **how to split once one machine isn't enough** (Cluster). Read [part 1](/en/posts/redis-ben-trong-vi-sao-nhanh) first if the single-threaded event loop and the role of `fork()` aren't clear yet.

RDB snapshots the whole dataset periodically (loses minutes), AOF logs every command (loses ~1 second), hybrid combines both; choose by the role Redis plays.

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

- `SAVE`: the main thread writes the file itself until it finishes; not for production. Automatic snapshots follow `save`, the Redis 7 default being `save 3600 1 300 100 60 10000`: snapshot on ≥1 change in 1 hour, 100 in 5 minutes, or 10,000 in 1 minute.
- `BGSAVE`: the child writes the snapshot from its copy of memory. Parent and child share memory pages; the more writes during a snapshot, the more memory grows. RDB can lose several minutes of data.
- `fork()` copies the page table.
- RDB's strengths: compact files, a sequential read on reload with no replaying of commands, handy for backups and moving data.
- 10–20 ms per GB is the figure on a virtual machine; the stall happens on every `BGSAVE` or AOF rewrite. While the child writes, every page the parent modifies gets copied.
- `latest_fork_usec` is in `INFO persistence`. Transparent Huge Pages make copy-on-write copy whole 2 MB pages. Keep each instance moderately sized (a few tens of GB or less).
- The #1 persistence trap: `fork()` on a large instance blocks the main thread for hundreds of ms and can trigger the OOM killer.
::::

::::deep[AOF: appendfsync, rewrite, multi-part AOF and when a slow disk blocks the main thread]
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

- AOF is a file you only ever add to the end of. `always`: fsync after every event loop iteration that had writes. `everysec`: fsync once per second on a background thread. `no`: let the OS flush on its own (often ~30 seconds on Linux).
- The Redis process dies (killed, crashed): the OS still flushes the page cache. The whole machine dies: power loss, kernel panic.
- AOF's cons: larger files than RDB, slower reloads (commands are replayed), and `always` or a congested disk can slow down the main thread.

Logging **after** execution has two benefits: no need to validate a command's syntax first (a bad command is rejected when it runs, so it never reaches the log), and logging doesn't slow down the command itself. The cost: if Redis dies between running a command and logging it, that command is lost.

The AOF keeps growing, so Redis **rewrites** it periodically (`BGREWRITEAOF`, triggered automatically by `auto-aof-rewrite-percentage 100` and `auto-aof-rewrite-min-size 64mb`): a child process writes the current state as the fewest possible commands (1,000 `INCR`s become a single `SET`).

Since Redis 7.0 the AOF is **multi-part**: a base file, incr files and a manifest, inside the `appendonlydir` directory (set by `appenddirname`). A rewrite only creates a new base and opens a new incr file, and no longer has to keep a rewrite buffer in memory as before. Valkey inherits the same mechanism. Redis 8.10 (July 2026) adds the `BACKUP` command family (`BACKUP START`, `BACKUP SEAL`, `BACKUP CLEANUP`), built on multi-part AOF, so backups no longer require pausing rewrites.

:::pitfall[A slow disk makes AOF `everysec` block the main thread, not just lose 1 second of data]{level=senior}
With `everysec`, `fsync` runs on a background thread. But if the previous `fsync` still hasn't finished after 2 seconds (a congested disk, the same disk as an AOF rewrite or a backup), the main thread **waits** on the next `write()`, and the log says "Asynchronous AOF fsync is taking too long (disk is busy?)". At that point the latency of every command spikes.

Put the AOF on a dedicated disk, consider `no-appendfsync-on-rewrite yes` (accepting more loss while a rewrite is running), and alert on `aof_delayed_fsync` in `INFO persistence`.
:::
::::

::::deep[Hybrid: RDB at the head, AOF at the tail, and choosing persistence by role]
When the AOF is rewritten, the base is written in **RDB format** and new commands are appended in AOF format (`aof-use-rdb-preamble`, on by default since 5.0).

:::tradeoff[Choose the persistence mode based on Redis's role]{level=senior}
- **Pure cache**: turn both off (`save ""`, `appendonly no`) or keep infrequent RDB snapshots.
- **Losing a few minutes is acceptable**: RDB.
- **Needs durability** (sessions, queues, locks): AOF `everysec` + hybrid, plus RDB for backups.
- **Not a single write may be lost**: Redis is the wrong tool, since replication is still asynchronous.
:::

- `aof-use-rdb-preamble` arrived in Redis 4.0. It loads almost as fast as RDB and loses as little as AOF. On startup Redis loads the RDB part, then replays the remaining commands. The downsides: the file is no longer human-readable (the head is binary), and Redis before 4.0 can't read it; the second hardly matters today.
- Pure cache: reload from the database if lost; infrequent RDB so a restart doesn't start with a "cold cache". Losing minutes is fine for recomputable leaderboards, statistics. Durability also covers rate-limit counters; RDB snapshots go to off-site backups; at most ~1 second lost when the whole machine dies.
- Not a single write may be lost: even with `appendfsync always`, a failover can lose data. Use a database with synchronous commits, or MemoryDB (which writes a multi-AZ log before replying).
::::

::::deep[Replication: PSYNC, full sync, partial sync and the 1 MB backlog trap]
The master streams writes **asynchronously** to replicas: you gain read scaling and a hot standby, and in exchange may lose writes on failover. A replica syncs with `PSYNC`: the first time or when far behind it gets a full sync (a whole RDB), after a short disconnect a partial sync from the backlog. Failing over is the job of Sentinel or Cluster.

1. The replica (formerly called a slave, renamed in 5.0) connects and sends `PSYNC <replid> <offset>`.
2. The first time, or when too far behind: a **full sync**. The master produces an RDB and sends it, buffering new commands meanwhile and sending them once the replica has loaded the snapshot. Since Redis 7, `repl-diskless-sync yes` is the default: streamed straight over the socket, no file written.
3. After that the master **streams every write command**, asynchronously.
4. After a short disconnect: a **partial sync**. The **replication backlog** is a ring buffer of the most recent commands (`repl-backlog-size 1mb` by default). If the replica's offset is still inside it, only the missing part is sent.

Redis 8.0 changes the full sync: the snapshot and the stream of new writes travel in parallel over two connections, and the accumulated writes are buffered on the replica instead of the master. In Redis's benchmark (10 GB of data, 25 GB of changes) the full sync was 18% faster (101 vs 123 seconds) and the master's peak buffer 35% smaller. Valkey 8.0 has a similar mechanism called **dual-channel replication**, enabled with `dual-channel-replication-enabled yes` on both sides and requiring `repl-diskless-sync`.

:::pitfall[The default 1 MB replication backlog forces a full resync every time the network flaps]{level=senior}
At 5 MB/s of writes, a 1 MB backlog only holds 0.2 seconds of commands. A replica that loses its connection for 1 second falls out of the backlog and needs a full sync: the master calls `fork()`, ships the entire dataset over the network, and the replica drops its old data and reloads.

If the commands accumulated during the full sync exceed `client-output-buffer-limit replica` (256 MB / 64 MB over 60 seconds by default), the master drops the connection and the full sync starts over, never finishing. Set `repl-backlog-size` = write rate per second × seconds of disconnection you want to tolerate (often hundreds of MB), and raise the replica buffer limit.
:::
::::

::::deep[Asynchronous means data can be lost: WAIT, min-replicas and reading from replicas]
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

- `WAIT` makes a write "nearly synchronous": the client blocks until the previous writes are acknowledged by N replicas. On timeout the write has still been applied on the master.
- `min-replicas-to-write` bounds the window of lost writes when the master is isolated (**split brain**: two nodes both believing they are the master).

Replicas may be a few ms to a few seconds behind: fine for product catalogues, leaderboards; wrong for **read-your-writes** (reading back what you just wrote). In Lettuce you choose with `ReadFrom.REPLICA_PREFERRED` or `ReadFrom.UPSTREAM`.
::::

::::deep[Sentinel: SDOWN, ODOWN, leader election and the isolated old master]
Separate processes (usually 3 or 5, on different machines) monitor the master, promote a replica when it dies, and tell clients where the current master is. Valkey ships `valkey-sentinel` speaking the same protocol.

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

- SDOWN is subjectively down ("I think it's dead"), ODOWN is objectively down. Lettuce and Jedis support service discovery out of the box and switch automatically on failover.
- Clients don't hard-code the master. Other cons of Sentinel: still asynchronous (a failover can lose writes), more processes to operate, neither writes nor capacity scale. No failover, exactly when you need it most.
- Priority order when choosing a replica: `replica-priority`, then the largest replication offset (the freshest data), then the smallest run ID. The leader sends `REPLICAOF NO ONE` to the chosen replica, then reconfigures the remaining replicas to follow the new master.
- The lost machine is often the very one running the master and one sentinel. The 3 machines can be 3 availability zones.
- An old master cut off from the network but still alive keeps accepting writes from clients on its side, and those writes are lost when it rejoins as a replica.
::::

::::deep[Redis Cluster: hash slots, gossip, why 16,384 slots]
Cluster splits the keyspace across several masters, each with replicas, failing over without Sentinel; in exchange, multi-key commands need every key in the same slot. There are **16,384 hash slots**; a key belongs to slot `CRC16(key) mod 16384`, and each master owns a set of slots.

```mermaid
flowchart TB
  K1["CRC16(key2) mod 16384 = 4998"] --> M1["Master 1: slots 0-5460"]
  K2["CRC16(key1) mod 16384 = 9189"] --> M2["Master 2: slots 5461-10922"]
  K3["CRC16(foo) mod 16384 = 12182"] --> M3["Master 3: slots 10923-16383"]
  M1 --> S1[Replica 1]
  M2 --> S2[Replica 2]
  M3 --> S3[Replica 3]
```

Nodes exchange state over the **cluster bus** (data port + 10000) using **gossip**; when a master stays silent past `cluster-node-timeout`, one of its replicas takes over. A majority of masters must see the master as silent before its replica stands for election. **Gossip**: each node tells a few others who is alive and who owns which slots, and the news spreads through the cluster.

**Why 16,384 and not 65,536** (CRC16 yields up to 65,536 values)? Every heartbeat packet carries a bitmap of the sender's slots: 16,384 bits = 2 KB, 65,536 bits = 8 KB, too heavy for packets sent constantly. Cluster is designed for at most ~1,000 masters, for which 16,384 slots is fine-grained enough. Valkey 9.0 claims clusters of up to 2,000 nodes.

**Why slots and not consistent hashing?** Slots let you **move individual slots** explicitly (resharding, rebalancing), and "which slot lives where" is a small table that every node and client can cache.
::::

::::deep[MOVED, ASK and atomic slot migration]
A node that doesn't own the slot answers with a redirect:

| Reply | Meaning | What the client does |
| --- | --- | --- |
| `-MOVED 3999 10.0.0.2:6379` | The slot has moved for good | **Updates its slot table** and retries |
| `-ASK 3999 10.0.0.3:6379` | The slot is mid-migration | Sends `ASKING` then the command to the new node **once** |

Lettuce and Jedis `JedisCluster` load the slot table at startup with `CLUSTER SHARDS`, so they hit the right node from the start. A client can send to any node; with `ASK`, this key is already on the new node and the client doesn't update its table.

The legacy way to move a slot goes key by key (`CLUSTER SETSLOT ... MIGRATING/IMPORTING`, `CLUSTER GETKEYSINSLOT`, `MIGRATE`): during the move clients get `ASK`, multi-key commands get `TRYAGAIN`, and big keys cause latency spikes. **Atomic slot migration** copies the whole slot plus the stream of new writes to the target, like a replication, then hands over ownership once; clients only see a `MOVED` at the end.

| | Redis | Valkey |
| --- | --- | --- |
| Since | 8.4 (November 2025) | 9.0 (October 2025) |
| Command | `CLUSTER MIGRATION IMPORT <start> <end>` sent to the target node | `CLUSTER MIGRATESLOTS SLOTSRANGE <start> <end> NODE <id>` |
| Monitor, cancel | `CLUSTER MIGRATION STATUS`, `CLUSTER MIGRATION CANCEL` | `CLUSTER GETSLOTMIGRATIONS`, `CLUSTER CANCELSLOTMIGRATIONS` |

Redis's benchmark: moving a third of the slots of a 3-shard cluster (~5 GB) took 6.4 seconds, versus 192–219 seconds key by key.
::::

::::deep[Hash tags, the slot hash function in Java and the too-coarse tag trap]
`MGET`, `SUNION`, `RENAME`, `MULTI`, Lua only work when every key is in the same slot, otherwise you get `CROSSSLOT Keys in request don't hash to the same slot`. A **hash tag** `{...}` hashes only the part inside the braces: `user_profile:34` (slot 11933) and `user_session:34` (12053) both land in slot 9745 once tagged `{34}`.

A hash tag is a non-empty `{...}` part; without it the two keys above may sit on two nodes, so `MGET` on both fails. `MULTI` transactions and Lua scripts are limited the same way.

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

::::deep[What Cluster doesn't allow]
It scales reads, writes and capacity, but Redis Cluster only has database 0 (no `SELECT`; Valkey 9.0 allows several databases in Cluster). Multi-key commands only work within one slot, `KEYS`/`SCAN` only per node, and pub/sub is broadcast to every node (since 7.0 there is **sharded pub/sub**, `SPUBLISH`).

- You give up a few features of single-node Redis; transactions and Lua are also limited to one slot; `SPUBLISH` is scoped to a slot.
- To walk the whole keyspace you iterate `SCAN` over every master.
- The client must support cluster mode; some old libraries and proxies don't.
- Still asynchronous (writes lost on failover), more complex operations (resharding, slot rebalancing).
::::

::::deep[Choosing a deployment mode: the detailed trade-off]
Choose by need rather than defaulting to Cluster: if the data fits on one machine, Sentinel is usually enough.

| Mode | When |
| --- | --- |
| Single node (optionally with RDB) | Dev, secondary caches; no HA |
| Master + replica, manual failover | Hot standby, read scaling, a few minutes of downtime is fine |
| Sentinel | Data fits on one machine (a few tens of GB), automatic failover needed |
| Cluster | Data or write load outgrows one node, or you want `fork()` to be fast |
| Managed (ElastiCache, Memorystore, Azure Cache) | Removes most of the operations work |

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

::::deep[Redis 8 and Valkey: what's shared and what differs for persistence, replication, Cluster]
In March 2024 Redis moved from BSD to RSALv2/SSPLv1 starting with 7.4; the Linux Foundation forked 7.2.4 as Valkey (BSD 3-clause). Redis 8.0 (May 2025) added AGPLv3 as an option. Licensing details are in [part 1](/en/posts/redis-ben-trong-vi-sao-nhanh).

| | Redis 8.x | Valkey 8.x / 9.x |
| --- | --- | --- |
| License | ≤ 7.2: BSD; 7.4: RSALv2/SSPLv1; from 8.0: RSALv2, SSPLv1 or AGPLv3 | BSD 3-clause |
| RDB, AOF, multi-part AOF, hybrid | As described above | Same (inherited from 7.2) |
| Full sync | 8.0: snapshot and write stream in parallel over two connections | 8.0: dual-channel replication (`dual-channel-replication-enabled`) |
| Sentinel | `redis-sentinel` | `valkey-sentinel`, same protocol |
| Slot migration | Atomic since 8.4 | Atomic since 9.0 |
| Databases in Cluster | db 0 only | Several since 9.0 |
| Modules | 8.0 folds the Query Engine, JSON, time series and 5 probabilistic structures into the main distribution | Separate modules (for example Valkey Search) |

Moving to Valkey: from Redis ≤ 7.2, copy the RDB file or have Valkey `REPLICAOF` Redis and then `REPLICAOF NO ONE`; for a cluster, add Valkey nodes as replicas and `CLUSTER FAILOVER`. Valkey's docs state that data files from Redis 7.4 onwards are **not compatible**, so from Redis 7.4+ or 8 you need another method (for example a key-level copy with an external tool).
::::

## 5. Working with AI

**Key idea:** AI-written config runs on a dev machine straight away; you check how much is lost when one machine dies or the network flaps.

**Hand to AI:** generate `redis.conf`, `sentinel.conf` and a docker-compose for 1 master, 2 replicas, 3 sentinels. Write a chaos test with Testcontainers: kill the master, cut a replica off for 30 seconds. Summarise `INFO replication`.

**Check in AI-written config:**

- [ ] At least 3 sentinels on 3 different machines.
- [ ] A master with persistence off must not auto-restart (an empty master wipes its replicas).
- [ ] Sessions and locks don't run with `appendonly no`.
- [ ] `repl-backlog-size` = write rate per second × seconds of disconnection to tolerate.
- [ ] `ReadFrom.REPLICA_PREFERRED` isn't on a read-your-writes path.
- [ ] Hash tags are at the level of one entity, not a tenant or a date.
- [ ] Commands match the version: `CLUSTER MIGRATION` exists only in Redis 8.4+, `CLUSTER MIGRATESLOTS` in Valkey 9.0+.

**Sample prompt:**

```text
Here are redis.conf, sentinel.conf and the Lettuce config of our session service (3 GB, 4,000 writes/s).
1. For each incident: the Redis process dies, the master's machine dies, the master-replica link is down for 30 seconds,
   estimate how many writes can be lost and explain why.
2. Point out any setting that would stop a failover or make a replica full-sync in a loop.
3. State whether you assume Redis or Valkey and which version; flag commands that exist on only one side.
Don't change the config until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement, not typing: review AI-written config, choose among proposals, read an incident.

### Exercise 1: Review an AI-written HA config

AI generates config for a session Redis, described as "full HA, no lost sessions". Two machines, each with one Redis and one sentinel: `sentinel monitor mymaster 10.0.0.1 6379 1`. The master sets `save ""`, `appendonly no` "because the replicas already have the data", and systemd `Restart=always`. Find the bugs, how to prove them, and how to fix them.

::::deep[Solution to Exercise 1]
- **Two sentinels**: a quorum of 1 can mark ODOWN, but electing a leader needs a majority of live sentinels. Losing the master's machine also loses one sentinel, leaving 1/2: no failover. A network split between the two machines is the same: neither side has a majority.
- **Master without persistence + auto-restart**: Redis dies, systemd brings it back immediately with an empty dataset, faster than the sentinels can mark it down. Both replicas sync from the empty master and **wipe** their own data. Redis's replication docs warn about exactly this case.
- Proof: run the docker-compose, write 10,000 sessions, `kill -9` the master process and let it restart; count `DBSIZE` on a replica after 5 seconds. Power off the master's machine to see that no failover happens.
- Fix: 3 sentinels on 3 machines, quorum 2; AOF `everysec` + hybrid on the master; if persistence must stay off on the master, drop the auto-restart; add `min-replicas-to-write 1`.
::::

### Exercise 2: Choose among the AI's proposals for three Redis instances

A booking system needs three Redis instances. Instance (a) caches flight searches, 8 GB. Instance (b) holds sessions for 2 million users, 3 GB; a lost session means logging in again. Instance (c) holds seats for 10 minutes, 200 MB; a loss could sell the same seat twice.

AI proposes "one 6-node Cluster for all three, `appendfsync always`". Choose persistence, HA and eviction for each; where is the proposal wrong?

::::deep[Solution to Exercise 2]
The AI's proposal mixes three roles in one place. Cache eviction would push sessions out too. `always` slows every command and still loses writes on failover. 11 GB fits on one machine, so Cluster isn't needed yet.

- **(a) Search cache**: no persistence (or infrequent RDB to avoid a cold cache), `allkeys-lru`, Sentinel or one master + replica. Losing everything only makes the database run hot for a while; add stampede protection for restarts.
- **(b) Sessions**: AOF `everysec` + hybrid, `noeviction` (sessions must not be evicted to make room), Sentinel with 3 nodes. Losing 1 second of new sessions when a machine dies is acceptable (users log in again).
- **(c) Seat holds**: Redis **should not** be the source of truth. Seats must be held in the database with a conditional statement or `SELECT ... FOR UPDATE` (see [concurrent seat holds](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)); Redis only serves as a fast front-line filter or an expiry timer. The reason: an asynchronous failover can lose a seat hold that was just written, and two people buy the same seat. If you still use Redis, give it a separate instance, `noeviction`, AOF, `min-replicas-to-write 1`, and keep the database as the final check.
::::

### Exercise 3: Read an incident of a replica full-syncing in a loop

The master writes 8 MB/s of replication commands on average, 20 MB/s at peak. The link to a replica in another region sometimes flaps for up to 30 seconds. Afterwards the master's log repeats for minutes: `Unable to partial resync with replica ... for lack of backlog`, `Starting BGSAVE for SYNC`, `scheduled to be closed ASAP for overcoming of output buffer limits`; `latest_fork_usec` is 600,000. Diagnose, say what you do in the next 15 minutes, and what `repl-backlog-size` should be.

::::deep[Solution to Exercise 3]
Diagnosis: the default backlog is too small, so every disconnect forces a full sync; during the full sync the accumulated commands exceed `client-output-buffer-limit replica`, the master drops the connection and the full sync starts over. Every round calls `fork()` again (a 600 ms main-thread stall).

Next 15 minutes: `CONFIG SET client-output-buffer-limit "replica 0 0 0"` or a limit large enough for the running full sync to finish, then grow the backlog with `CONFIG SET repl-backlog-size`.

Sizing: for a partial sync to still work after 30 seconds at peak, you need 20 MB × 30 = 600 MB; with a safety margin, about 1 GB. The backlog is allocated only once on the master (shared by all replicas), so 1 GB is an acceptable cost compared with a full sync of a dataset of tens of GB.

At the same time, raise `client-output-buffer-limit replica` so a full sync (if it still happens) isn't cut off halfway, and track `master_repl_offset` against each replica's offset to alert on lag. Moving to Redis 8, or enabling dual-channel replication on Valkey 8+, keeps the accumulated writes on the replica instead of the master, but doesn't replace a big enough backlog.
::::

::::deep[References]
- [Redis: licenses by version](https://redis.io/legal/licenses/)
- [Redis Open Source 8.0 release notes](https://redis.io/docs/latest/operate/oss_and_stack/stack-with-enterprise/release-notes/redisce/redisos-8.0-release-notes/)
- [Redis 8.0-M03: the new replication mechanism](https://redis.io/blog/redis-8-0-m03-is-out-even-more-performance-new-features/)
- [Redis persistence (multi-part AOF, `BACKUP`)](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
- [Redis replication](https://redis.io/docs/latest/operate/oss_and_stack/management/replication/)
- [Atomic slot migration in Redis 8.4](https://redis.io/blog/atomic-slot-migration/)
- [Linux Foundation launches Valkey](https://www.linuxfoundation.org/press/linux-foundation-launches-open-source-valkey-community)
- [Valkey replication (dual-channel)](https://valkey.io/topics/replication/)
- [Introducing Valkey 9.0](https://valkey.io/blog/introducing-valkey-9/)
- [Valkey 9.0: atomic slot migration](https://valkey.io/blog/atomic-slot-migration/)
- [Migrating from Redis to Valkey](https://valkey.io/topics/migration/)
::::

## Remember

- [ ] Say how much RDB, AOF `always`/`everysec`/`no` and hybrid lose when the process dies and when the whole machine dies.
- [ ] `fork()` blocks the main thread and inflates memory; know how to mitigate it.
- [ ] A write acknowledged with "OK" can still vanish on failover; `WAIT`/`min-replicas-to-write` only narrow the risk.
- [ ] You need at least 3 sentinels; a quorum is not a majority.
- [ ] Tell MOVED from ASK, and use hash tags at the level of one entity.
- [ ] Fits on one machine: Sentinel; outgrows it: Cluster.
- [ ] Say where Redis 8 and Valkey differ; files from Redis 7.4+ can't be copied straight into Valkey.
- [ ] Review AI-generated config: number of sentinels, the master's persistence, backlog, hash tags.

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
