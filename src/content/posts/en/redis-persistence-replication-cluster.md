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

A Redis that runs in RAM has two questions to answer before it goes to production: **what survives a restart** (persistence) and **what happens when the machine dies** (replication, failover). A third question arrives once the data or the write load outgrows one machine: **how do we split it** (Cluster). This post covers all three, focusing on what can be lost and why, because that is what senior interviews like to dig into.

Read [part 1](/en/posts/redis-ben-trong-vi-sao-nhanh) first if the single-threaded event loop and why `fork()` matters aren't clear yet.

## 1. Persistence: RDB, AOF and hybrid

### 1.1. RDB: a full snapshot

RDB is a binary file containing the entire dataset at one point in time. There are two ways to create it:

- `SAVE`: the main thread writes the file itself and **blocks every command** until it finishes. Almost never used in production.
- `BGSAVE`: Redis calls `fork()` to create a child process; the child writes the snapshot from its copy of memory while the parent keeps serving.

Automatic snapshots follow the `save` setting. The Redis 7 default is `save 3600 1 300 100 60 10000`: take a snapshot if there was at least 1 change in 1 hour, 100 in 5 minutes, or 10,000 in 1 minute.

```mermaid
flowchart LR
  M[Main process] -->|fork| C[Child process]
  M -->|keeps accepting writes| MEM[Modified memory pages get copied]
  C -->|reads the memory snapshot taken at fork| F[dump.rdb.tmp]
  F -->|atomic rename| R[dump.rdb]
```

`fork()` uses **copy-on-write**: parent and child share memory pages, and only pages the parent modifies after the fork get copied. The more writes during a snapshot, the more memory grows; in the worst case it nearly doubles.

Pros: compact files, fast reloads (a sequential read, no replaying of commands), convenient for backups and moving data elsewhere. Cons: **you lose every change since the last snapshot** (possibly several minutes), and every snapshot is a heavy `fork()`.

:::pitfall[`fork()` on a large instance blocks the main thread, and copy-on-write can trigger the OOM killer]{level=senior}
`fork()` has to copy the process's page table. This runs on the main thread and is proportional to the amount of RAM: around 10–20 ms per GB on a virtual machine, so a 50 GB instance can stall for hundreds of ms on every `BGSAVE` or AOF rewrite. On top of that, while the child is writing, every page the parent modifies gets copied; if `maxmemory` is set close to the machine's RAM, the OOM killer may kill Redis. Monitor `latest_fork_usec` in `INFO persistence`, disable Transparent Huge Pages (they make copy-on-write copy whole 2 MB pages), leave 30–50% of RAM free, and keep each instance moderately sized (a few tens of GB or less).
:::

### 1.2. AOF: logging every command

AOF (append-only file) appends every write command. The order is **execute first, log afterwards**: the command runs in memory, then it is placed in the AOF buffer, then the buffer is `write()`-ten to the file and `fsync()`-ed according to the policy.

```mermaid
flowchart LR
  CMD[Write command] --> EXE[Run in memory]
  EXE --> BUF[AOF buffer]
  BUF -->|write before replying in the next loop| OS[OS page cache]
  OS -->|fsync per appendfsync| DISK[(Disk)]
```

Logging **after** execution has two benefits the slides mention: there's no need to validate a command's syntax before logging it (a bad command is rejected when it runs, so it never reaches the log), and logging doesn't slow down the command itself. The cost: if Redis dies between running a command and logging it, that command is lost.

`appendfsync` decides the safety level:

| Value | Meaning | Maximum loss when the machine dies |
| --- | --- | --- |
| `always` | fsync after every event loop iteration that had writes | almost nothing (a few commands from the current iteration) |
| `everysec` (default) | fsync once per second on a background thread | about 1 second, up to 2 seconds if the disk is slow |
| `no` | let the OS flush on its own (often ~30 seconds on Linux) | tens of seconds |

Keep the distinction clear: if **the Redis process dies** (killed, crashed), data already `write()`-ten to the page cache survives, and the OS will flush it to disk. Only when **the whole machine dies** (power loss, kernel panic) is the un-`fsync`-ed part lost.

The AOF keeps growing, so Redis **rewrites** it periodically (`BGREWRITEAOF`, triggered automatically by `auto-aof-rewrite-percentage 100` and `auto-aof-rewrite-min-size 64mb`): a child process writes the current state as the fewest possible commands (1,000 `INCR`s become a single `SET`). Since Redis 7 the AOF is **multi-part**: a base file, incr files and a manifest, inside the `appendonlydir` directory; a rewrite only creates a new base and opens a new incr file, and no longer has to keep a rewrite buffer in memory as before.

AOF downsides: larger files than RDB, slower reloads (commands have to be replayed), and with `always` or a congested disk, writing can slow down the main thread.

:::pitfall[A slow disk makes AOF `everysec` block the main thread, not just lose 1 second of data]{level=senior}
With `everysec`, `fsync` runs on a background thread. But if the previous `fsync` still hasn't finished after 2 seconds (a congested disk, the same disk as an AOF rewrite or a backup), the main thread **waits** on the next `write()`, and the log says "Asynchronous AOF fsync is taking too long (disk is busy?)". At that point the latency of every command spikes. Put the AOF on a dedicated disk, consider `no-appendfsync-on-rewrite yes` (accepting more loss while a rewrite is running), and alert on `aof_delayed_fsync` in `INFO persistence`.
:::

### 1.3. Hybrid: RDB at the head, AOF at the tail

Redis 4.0 introduced `aof-use-rdb-preamble`, on by default since 5.0. When the AOF is rewritten, the base part is written in **RDB format** (fast, compact), and new commands after that are appended in AOF format. On startup Redis loads the RDB part and then replays the remaining commands.

You get the best of both: loading almost as fast as RDB, losing as little data as AOF. The downsides the slides list: the file is no longer human-readable (the head is binary), and Redis versions before 4.0 can't read it. Today the second one hardly matters.

:::tradeoff[Choose the persistence mode based on Redis's role]{level=senior}
- **Pure cache** (reload from the database if lost): turn both off (`save ""`, `appendonly no`), or keep only infrequent RDB snapshots so a restart doesn't start with a "cold cache". Don't pay for `fork()` for data you don't need.
- **Data where losing a few minutes is acceptable** (recomputable leaderboards, statistics): RDB.
- **Data that needs durability** (sessions, queues, rate-limit counters, locks): AOF `everysec` + the hybrid preamble, plus periodic RDB snapshots for off-site backups. At most about 1 second lost when the whole machine dies.
- **Not a single write may be lost**: Redis is the wrong tool. Even with `appendfsync always`, replication is still asynchronous, so a failover can lose data (section 2). Use a database with synchronous commits, or a service like MemoryDB (which writes a multi-AZ log before replying).
:::

## 2. Replication

### 2.1. How it works

One **master** accepts every write; **replicas** (the slides call them slaves, the old name changed in 5.0) receive a copy. The process:

1. The replica connects and sends `PSYNC <replid> <offset>`.
2. The first time, or when it has fallen too far behind: a **full sync**. The master produces an RDB (since Redis 7, `repl-diskless-sync yes` by default: streamed straight over the socket instead of written to a file), sends it to the replica, buffers new commands in the meantime, and sends them once the replica has loaded the snapshot.
3. After that the master **streams every write command** to the replica, asynchronously.
4. After a short disconnect: a **partial sync**. The master keeps a **replication backlog** (`repl-backlog-size 1mb` by default) with the most recent commands; if the replica's offset is still inside the backlog, only the missing part is sent.

Pros: you can scale **reads** (read from replicas) and you have a hot standby. Cons: **no consistency guarantee** (replicas lag slightly), and replication by itself doesn't fail over: when the master dies, who takes its place? That's the job of Sentinel or Cluster.

:::pitfall[The default 1 MB replication backlog forces a full resync every time the network flaps]{level=senior}
At 5 MB/s of writes, a 1 MB backlog only holds 0.2 seconds of commands. A replica that loses its connection for 1 second falls out of the backlog and needs a full sync: the master calls `fork()`, ships the entire dataset over the network, and the replica drops its old data and reloads. If the commands accumulated during the full sync exceed `client-output-buffer-limit replica` (256 MB / 64 MB over 60 seconds by default), the master drops the connection and the full sync loop starts over and never finishes. Set `repl-backlog-size` to the write rate per second times the number of seconds of disconnection you want to tolerate (often hundreds of MB), and raise the replica buffer limit.
:::

### 2.2. Asynchronous means data can be lost

The master replies to the client **before** the replica receives the command. If the master dies right after replying "OK" and a replica is promoted to master, that command is gone, even though the client saw it succeed.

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

Two tools reduce the risk without eliminating it:

- `WAIT numreplicas timeout`: the client blocks until the previous writes are acknowledged by at least N replicas. It makes important writes "nearly synchronous", but an acknowledgement means the replica received the write, not necessarily that it fsynced it, and on timeout the write has still been applied on the master.
- `min-replicas-to-write N` + `min-replicas-max-lag S`: the master **refuses writes** if fewer than N replicas have a lag of ≤ S seconds. This bounds the window of lost writes when the master is isolated (split brain).

### 2.3. Reading from replicas

Reading from replicas spreads the read load, but you may see data that is a few ms to a few seconds old. That's fine for data that tolerates lag (product catalogues, leaderboards) and wrong for "read back what I just wrote" (read-your-writes), such as a user profile that was just edited. In Lettuce you choose with `ReadFrom.REPLICA_PREFERRED` or `ReadFrom.UPSTREAM`.

## 3. Sentinel: automatic failover

Sentinels are separate processes (usually 3 or 5, on different machines) that do three jobs:

1. **Monitoring** the master and replicas with `PING`.
2. **Automatic failover**: when a sentinel gets no reply from the master for longer than `down-after-milliseconds`, it marks it **subjectively down** (SDOWN). When a **quorum** of sentinels agrees, the master becomes **objectively down** (ODOWN). The sentinels elect a **leader** (which needs an absolute majority, Raft-style), and the leader picks the best replica (by `replica-priority`, then the largest replication offset, then the smallest run ID), sends it `REPLICAOF NO ONE`, and reconfigures the remaining replicas to follow the new master.
3. **Service discovery**: clients don't hard-code the master's address but ask a sentinel with `SENTINEL get-master-addr-by-name mymaster`. Redis clients (Lettuce, Jedis) support this out of the box and switch automatically on failover.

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

Pros: failover is automatic, and a new master is up within seconds to tens of seconds. Cons: replication is still **asynchronous**, so a failover can lose writes; there are more processes to operate; and every write still goes to **a single master**, so neither writes nor capacity scale.

:::pitfall[Two sentinels are never enough for a safe failover]{level=senior}
Electing a leader needs a **majority** of live sentinels, not just the quorum. With 2 sentinels, losing one machine (often the very machine running the master and one sentinel) leaves the remaining sentinel at 1/2, which is not a majority, so no failover happens, exactly when you need it most. Run at least 3 sentinels on 3 independent machines (or 3 availability zones). Also, when the old master is cut off from the network but still alive, it keeps accepting writes from clients on its side, and those writes are lost when it rejoins as a replica; configure `min-replicas-to-write 1` so it stops accepting writes on its own.
:::

## 4. Redis Cluster: spreading data over several masters

### 4.1. Hash slots

Cluster splits the keyspace into **16,384 hash slots**. Each key belongs to slot `CRC16(key) mod 16384`, and each master owns a set of slots. With three masters splitting them evenly:

```mermaid
flowchart TB
  K1["CRC16(key2) mod 16384 = 4998"] --> M1["Master 1: slots 0-5460"]
  K2["CRC16(key1) mod 16384 = 9189"] --> M2["Master 2: slots 5461-10922"]
  K3["CRC16(foo) mod 16384 = 12182"] --> M3["Master 3: slots 10923-16383"]
  M1 --> S1[Replica 1]
  M2 --> S2[Replica 2]
  M3 --> S3[Replica 3]
```

Each master has its own replicas. The nodes talk to each other over the **cluster bus** (port = data port + 10000) using a gossip protocol: they exchange who is alive, who is dead and who owns which slots. When a majority of masters sees a master not responding for longer than `cluster-node-timeout`, one of its replicas stands for election and takes over. No Sentinel needed.

Why 16,384 and not 65,536 (CRC16 yields up to 65,536 values)? Every heartbeat packet carries a bitmap of the sender's slots; 16,384 bits = 2 KB, while 65,536 bits = 8 KB, too heavy for packets sent constantly. And Cluster is designed for at most about 1,000 masters, for which 16,384 slots is fine-grained enough.

Why slots and not consistent hashing? Slots let you **move individual slots** explicitly (resharding, rebalancing), and the "which slot lives where" state is a small table that every node and client can cache.

### 4.2. How the client finds the right node: MOVED and ASK

A client can send a command to any node. If that node doesn't own the key's slot:

- `-MOVED 3999 10.0.0.2:6379`: the slot has moved to another node for good. The client **updates its slot table** and retries. Good clients (Lettuce, Jedis `JedisCluster`) load the slot table at startup with `CLUSTER SHARDS` and send to the right node from the start.
- `-ASK 3999 10.0.0.3:6379`: the slot is **in the middle of migrating**; this particular key is already on the new node. The client sends `ASKING` followed by the command to the new node **once**, without updating its table.

### 4.3. Multi-key commands and hash tags

Commands that touch several keys (`MGET`, `SUNION`, `RENAME`, `MULTI` transactions, Lua scripts) only work when **every key is in the same slot**; otherwise Redis returns `CROSSSLOT Keys in request don't hash to the same slot`.

**Hash tags** solve this: if a key contains a non-empty `{...}`, only the part inside the braces is hashed. I rewrote Redis's hashing function in Java to check it:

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

Without a tag, user 34's two keys land in two slots (possibly on two nodes), so `MGET user_profile:34 user_session:34` fails. With the `{34}` tag, both are in slot 9745.

:::pitfall[A hash tag that is too coarse piles all the data into one slot]{level=senior}
A hash tag is a tool for **grouping a few related keys**, not a way to make multi-key commands convenient. Tagging by something that has a huge number of keys (`{tenant:big-customer}`, `{2026-11-18}`) puts millions of keys and all their traffic into **one slot on one node**: that node runs out of memory and gets overloaded while the others sit idle, and a slot can't be split. Choose tags at the level of one entity (one user, one cart, one flight), and if you need to group by something large, redesign so you don't need multi-key commands.
:::

### 4.4. What Cluster doesn't allow

- Only database 0, no `SELECT`.
- Multi-key commands, transactions and Lua only within one slot.
- `KEYS`/`SCAN` only per node; to walk the whole keyspace you must iterate over every master.
- Pub/sub messages are normally broadcast to every node (since 7.0 there is **sharded pub/sub**, `SPUBLISH`, scoped to a slot).
- The client must support cluster mode; some old libraries and proxies don't.

Pros: automatic failover, scaling of **both reads and writes** and capacity by adding masters, no dependence on a single master. Cons: still asynchronous (writes lost on failover), more complex operations (resharding, slot rebalancing), and the limitations above.

## 5. Choosing a deployment mode

The slides recommend Cluster. I think you should choose based on what you need:

:::tradeoff[Single node, master-replica, Sentinel or Cluster]{level=senior}
- **Single node** (optionally with RDB): dev environments, secondary caches where loss doesn't matter. Cheapest, no HA.
- **Master + replica with manual failover**: you want a hot standby and read scaling, and you can accept a few minutes of downtime while switching by hand.
- **Sentinel**: the data fits on one machine (a few tens of GB), the write load fits one command thread, and you need automatic failover. You keep every multi-key command, `SELECT` and arbitrary Lua. This is the sensible choice for most small and medium systems.
- **Cluster**: the data or the write load outgrows one node, or you want small instances so `fork()` is fast. You must design keys with hash tags and accept the multi-key limitations.
- **Managed** (ElastiCache, Memorystore, Azure Cache): takes away most of the operations work; you still need to understand the concepts above to choose a configuration and make sense of incidents.
- No mode turns Redis into a **lossless** store: replication is always asynchronous.
:::

## Exercises

### Exercise 1: choose persistence and a mode for three Redis instances

Task: a booking system has three Redis needs: (a) caching flight search results, 8 GB; (b) login sessions for 2 million users, 3 GB, where a lost session means the user has to log in again; (c) holding seats for 10 minutes before payment, 200 MB, where a loss could lead to the same seat being sold twice. Choose persistence, an HA mode and eviction for each.

Solution:

- **(a) Search cache**: no persistence (or infrequent RDB to avoid a cold cache), `allkeys-lru`, Sentinel or one master + replica. Losing everything only makes the database run hot for a while; add stampede protection for restarts.
- **(b) Sessions**: AOF `everysec` + hybrid, `noeviction` (sessions must not be evicted to make room), Sentinel with 3 nodes. Losing 1 second of new sessions when a machine dies is acceptable (users log in again).
- **(c) Seat holds**: Redis **should not** be the source of truth. Seats must be held in the database with a conditional statement or `SELECT ... FOR UPDATE` (see [concurrent seat holds](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)); Redis only serves as a fast front-line filter or an expiry timer. The reason: an asynchronous failover can lose a seat hold that was just written, and two people buy the same seat. If you still use Redis, give it a separate instance, `noeviction`, AOF, `min-replicas-to-write 1`, and keep the database as the final check.

### Exercise 2: size the backlog

Task: the master writes 8 MB/s of replication commands on average, 20 MB/s at peak. The network between two regions can flap for up to 30 seconds. What should `repl-backlog-size` be?

Solution: for a partial sync to still work after 30 seconds at peak, you need 20 MB × 30 = 600 MB; with a safety margin, about 1 GB. The backlog is allocated only once on the master (shared by all replicas), so 1 GB is an acceptable cost compared with a full sync of a dataset of tens of GB. At the same time, raise `client-output-buffer-limit replica` so a full sync (if it still happens) isn't cut off halfway, and track `master_repl_offset` against each replica's offset to alert on lag.

## Interview questions

### Mid

:::interview[How do RDB and AOF differ?]{level=mid}
RDB is a binary snapshot of the whole dataset, created by `BGSAVE` (forking a child process); it reloads fast and the file is compact, but you lose changes since the last snapshot. AOF appends every write command and fsyncs according to `appendfsync` (every second by default), losing at most about 1 second, but the file is larger, reloads more slowly and needs periodic rewrites. Hybrid mode (the default since 5.0 when AOF is on) writes the base in RDB format and then appends commands in AOF format.
:::

:::interview[Does `BGSAVE` block Redis?]{level=mid}
Writing the file doesn't, because the child process does it. But `fork()` itself blocks the main thread while it copies the page table, proportionally to the amount of RAM (tens to hundreds of ms on a large instance). Copy-on-write also makes memory grow with the amount of writes during the snapshot. `SAVE`, on the other hand, blocks completely.
:::

:::interview[Is Redis replication synchronous or asynchronous? What are the consequences?]{level=mid}
Asynchronous: the master replies to the client before the replica receives the command. Consequences: reads from replicas can be stale, and when the master dies and a replica is promoted, writes that were acknowledged with "OK" but hadn't reached the replica are lost. `WAIT` and `min-replicas-to-write` reduce the risk but don't make it truly synchronous.
:::

:::interview[What is a hash tag in Redis Cluster?]{level=mid}
A non-empty `{...}` part of a key: only that part is hashed with CRC16 to pick the slot. It is used to put related keys (`user_profile:{34}`, `user_session:{34}`) into the same slot, so multi-key commands, transactions and Lua can run on them. A tag that is too coarse piles many keys onto one node.
:::

### Senior

:::interview[How does a Sentinel failover work? How many sentinels do you need?]{level=senior}
Each sentinel pings the master; after `down-after-milliseconds` without a reply it marks it SDOWN. When a quorum agrees, it becomes ODOWN. The sentinels elect a leader, which needs a majority; the leader picks a replica (priority, largest offset, run ID), promotes it, reconfigures the other replicas and informs clients through service discovery. You need at least 3 sentinels on 3 independent machines so that a majority still exists after losing one machine.
:::

:::interview[Why does Redis Cluster have 16,384 slots?]{level=senior}
Heartbeats between nodes carry a slot bitmap; 16,384 bits is 2 KB, while 65,536 bits is 8 KB, too heavy to send constantly. Cluster targets at most about 1,000 masters, so 16,384 slots are fine-grained enough to spread evenly. Slots also allow moving data explicitly, piece by piece, during resharding.
:::

:::interview[What is the difference between MOVED and ASK?]{level=senior}
MOVED: the slot now belongs to another node permanently; the client updates its slot table and sends straight to the new node from then on. ASK: the slot is being migrated and this particular key is already on the target node; the client sends `ASKING` followed by the command to the target node for this one request only, without updating its slot table, because the slot still officially belongs to the source node until the migration finishes.
:::

:::interview[When do you choose Sentinel over Cluster?]{level=senior}
When the data fits on one node and the write load fits one command thread: Sentinel gives you automatic failover while keeping every multi-key command, multiple databases and Lua without slot restrictions, with simpler clients. Choose Cluster when you need to scale writes or capacity beyond one node, or want small instances so forks are fast, and you accept designing keys with hash tags.
:::

:::interview[Can Redis be used as a primary data store?]{level=senior}
Yes, for data that can tolerate a little loss (about 1 second with AOF everysec, more on failover because replication is asynchronous) and that fits in RAM. It is not a good fit for data where acknowledged writes must never be lost (money, inventory) or that needs complex queries, relations or multi-table transactions. In those cases Redis is a cache or an acceleration layer in front of the database, or you use a service with a durable log such as MemoryDB.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
