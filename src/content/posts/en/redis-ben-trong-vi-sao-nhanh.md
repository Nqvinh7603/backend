---
title: "Redis internals: why it is fast, how it stores data and how it removes expired keys"
description: "Redis runs commands on one thread and still handles hundreds of thousands of them per second: the event loop and I/O multiplexing, io-threads since version 6, a keyspace that is a hash table, compact encodings (listpack, intset, skiplist), SDS, and the two ways expired keys get removed. Plus a comparison with Memcached and the common misconceptions."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [redis, event-loop, io-multiplexing, redis-encoding, key-expiration, memcached]
---

> **Redis** series: **1. Redis internals: why it is fast** · [2. Persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster) · [3. Choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te)

"Redis is single-threaded, so how can it be fast?" comes up in almost every backend interview, and "because it runs in RAM" only gets you half the points. This post covers the other half: the event loop, how keys are stored, how expired keys are cleaned up, and why one `KEYS *` can freeze the whole system. Durability and scaling are in [part 2](/en/posts/redis-persistence-replication-cluster); cache failures (avalanche, hot keys, big keys, eviction) have [their own post](/en/posts/su-co-cache-avalanche-breakdown-penetration).

:::summary
- Redis's bottleneck is the network and memory, not the CPU: a `GET` costs a few hundred ns of CPU, a network round-trip 100–500 µs.
- Command execution is still **single-threaded** (even in Redis 7): no locks, every command is atomic. io-threads (v6) only parallelise socket I/O.
- The #1 trap: one O(N) command (`KEYS *`, `HGETALL` on a giant hash) blocks **every** client. Use `SCAN`.
- Small collections are stored compactly (listpack, intset) and convert for good past a threshold: a 513-field hash costs 5.6× a 512-field one.
- Expired keys are removed two ways: lazily when someone reads them, actively by a sampling cycle running 10 times per second.
- Key trade-off: a pure cache uses `allkeys-lru/lfu`; data that must not be lost uses `noeviction` on its own instance.

**Picture it:** Redis is a single, extremely fast checkout counter. Nobody ever fights over the same drawer, but one slow customer makes the whole queue wait.
:::

::::sheet
### What Redis is
An **in-memory key-value store** whose values have **types** (string, list, hash, set, sorted set, stream) with commands that run on the server. Memcached stores only byte strings, multi-threaded.

| | Redis | Memcached |
| --- | --- | --- |
| Command execution | One thread | Multi-threaded |
| Data types | Many types | Byte strings only |
| Persistence, replicas | RDB, AOF, Sentinel, Cluster | Not built in |

### Why it is fast
The bottleneck is **network and memory**, not CPU: a `GET` costs a few hundred ns of CPU, a network round-trip 100–500 µs. One **event loop** serves every socket.

```mermaid
flowchart TD
  C["Tens of thousands of clients"] --> E["epoll_wait: which sockets are ready"]
  E --> R["Read, parse command"]
  R --> X["Run on keyspace, one thread"]
  X --> W["Write reply to socket"]
  W --> S["serverCron 10 times/second"]
  S --> E
```

### What single-threaded means
**Command execution is still one thread**, even in Redis 7: no locks, every command is atomic. The price: one slow command makes **every** client wait.

- io-threads (v6): only parallel socket I/O, off by default.
- Persistence uses a child process via `fork()`.
- `KEYS *`, `HGETALL` on a giant hash block all: use `SCAN`.
- Need more cores: run several instances or Redis Cluster.

### Small is compact, big converts
Small collections use **listpack** (one contiguous byte array, no pointers). Past the threshold they convert for good to a hashtable.

```text
512 fields, listpack  -> 5,168 bytes
513 fields, hashtable -> 28,816 bytes (5.6×)
Threshold: ≤ 512 fields AND each value ≤ 64 B
Large sorted set: dict + skiplist, O(log N)
```

### Expiry and full memory
Expired keys are removed **lazily** when a command touches them, and **actively** by a sampling cycle 10 times per second. At `maxmemory`, `maxmemory-policy` decides.

| Instance role | Policy |
| --- | --- |
| Pure cache | `allkeys-lru` or `allkeys-lfu` |
| Sessions, locks, queues | `noeviction`, separate instance |
| Both mixed | Avoid; if forced, `volatile-lru` |

### Remember
- Network and RAM are the bottleneck, not CPU.
- `INCR` is atomic for free: one thread runs commands.
- Add TTL jitter to avoid mass expiry.
- Group small keys into hashes ≤ 512 fields to save RAM.
### Interview points
- Single-threaded yet fast? → Data in RAM, no locks, epoll serves many sockets.
- Is Redis 6 still single-threaded? → Commands yes; io-threads only handle sockets.
- What happens when memory is full? → Default `noeviction` rejects writes, reads still work.
### Common mistakes
- Running `KEYS *` in production and blocking Redis for seconds.
- One field over 64 bytes turns the whole hash into a hashtable.
- Many keys with the same TTL expiring together: latency spikes, cache avalanche.
::::

All numbers in this post were measured on Redis 7.4 running in Docker with the default configuration.

## 1. What Redis is, and how it differs from Memcached

**Key idea:** values have **types** and commands run on the server; Memcached stores only byte strings.

| | Redis | Memcached |
| --- | --- | --- |
| Command execution | One thread (optional extra I/O threads since 6) | Multi-threaded |
| Persistence, failover | RDB, AOF; replicas, Sentinel, Cluster | Not built in |
| Spreading over nodes | Redis Cluster (the server knows about slots) | The client hashes keys itself (consistent hashing) |
| Value size limit | 512 MB per string | 1 MB per item by default |

:::tradeoff[Redis or Memcached for caching]{level=mid}
- **Memcached**: a cache of small byte strings, when you want many cores on one machine and can accept losing everything on restart.
- **Redis**: when you need data structures, replicas, failover, persistence; the price is understanding eviction and cluster mode.
:::

::::deep[Redis features, choosing Redis or Memcached, and two common misconceptions]
- To add one element to a list you send `RPUSH` instead of pulling the whole list into the app.
- Value types include string, list, hash, set, sorted set, stream, bitmap, HyperLogLog and geo. On top of that you get transactions (`MULTI/EXEC`), Lua scripts and functions, pub/sub, persistence, replication, clustering, and eviction policies (dropping keys) for when memory runs out. Memcached has almost no extra features.
- Memcached is simple, with little to misconfigure. Redis fits when you need counters, rankings, queues, sets, or one tool for many jobs.
- Java/Spring teams usually pick Redis because Spring Data Redis, Spring Cache and Redisson are ready to use. The usual reason to choose Memcached today is a legacy system that already uses it.

:::pitfall[You often hear "Memcached has no cluster" and "Redis gets slow past 16 GB": both need correcting]{level=mid}
Memcached has no **server-side** cluster, but it has long been spread across many nodes with client-side consistent hashing; Facebook runs it on thousands of servers. "No cluster" only means no built-in replication or failover, not "can't scale".

16 GB is not a hard limit in Redis either. An oversized instance hurts elsewhere:

- `fork()` for snapshots and AOF rewrites costs time and copy-on-write memory (pages copied when written).
- Restarting or syncing a new replica takes many minutes.
- A single command thread is still a single thread.

That is why people split data into several moderately sized shards, not because RAM crosses some magic number.
:::
::::

## 2. Why Redis is fast

**Key idea:** RAM, one lock-free command thread, one event loop for every socket; the cost is that one slow command slows everyone.

### 2.1. The bottleneck is not the CPU

A `GET` in RAM costs a few hundred nanoseconds of CPU, a network round-trip inside one data center 100–500 microseconds: the time goes to the **network** and **socket syscalls**.

### 2.2. Four reasons

| Reason | What you get |
| --- | --- |
| Data lives in RAM | No disk seek on the read path |
| One thread runs commands | No locks, no context switches; `INCR` is safe for free |
| I/O multiplexing | `epoll` (Linux) / `kqueue` (macOS/BSD): only sockets with data ready |
| Optimised structures | listpack, intset when small; hash tables, skiplists when large (section 3) |

### 2.3. What the event loop looks like

Ask the kernel "which sockets are ready", then handle each one, like a waiter who only goes to tables with a raised hand.

```mermaid
flowchart LR
  C1[Client 1] --> E[epoll_wait]
  C2[Client 2] --> E
  C3[Client N] --> E
  E --> R[Read and parse commands]
  R --> X[Execute command on the keyspace]
  X --> W[Write reply to buffer]
  W --> S[Send reply to socket]
  S --> T[Timers: active expire, cron]
  T --> E
```

A command that takes 200 ms means every other client waits 200 ms.

:::pitfall[An O(N) command on a large collection blocks all of Redis, not just the client that called it]{level=mid}
`KEYS *`, `SMEMBERS` on a million-member set, `HGETALL` on a giant hash, `SUNION` of two large sets, `LRANGE 0 -1`, a synchronous `FLUSHALL`, a Lua script with a long loop: every other request (even a tiny `GET`) waits, p99 spikes, clients time out en masse.

How to avoid it: `SCAN`/`HSCAN`/`SSCAN`, block with ACLs (`-@dangerous`), watch `SLOWLOG GET` and `LATENCY DOCTOR`.
:::

### 2.4. What "single-threaded" means precisely

| Component | Which thread |
| --- | --- |
| Command execution | **One thread**, even in Redis 7; this is what makes commands atomic |
| io-threads (6.0) | Optional, off by default (`io-threads 1`); only read/parse requests, write replies |
| Persistence | **Child processes**: `BGSAVE` and AOF rewrites call `fork()` ([part 2](/en/posts/redis-persistence-replication-cluster)) |

To use many cores for running commands: several instances on one machine (one shard each) or Redis Cluster.

::::deep[Real limits, background bio threads, io-threads, and the Redis/Valkey license story]
| Redis hits its ceiling because of | Example |
| --- | --- |
| Memory | Data no longer fits in RAM: eviction or OOM |
| Network bandwidth | Large values × read rate (big keys) |
| One slow command | An O(N) command on a large collection, a long Lua script |

- The CPU only becomes the bottleneck with very many connections sending small commands. Even then the CPU-hungry part is socket I/O, exactly what io-threads in version 6 were introduced to offload.
- Persistence (if enabled) runs in a child process or as appends, so there is no disk seek on the read path.
- One thread means no race conditions inside the server; every command is atomic.
- Each event loop iteration ends with the periodic `serverCron`, run at a frequency of `hz` (10 times per second by default): active expiry, hash table resizing, statistics.

You often hear "since 6.0 Redis is no longer single-threaded" or "the main thread runs commands, other threads handle persistence and network I/O". Partly right; the "persistence" part needs the correction in the table above. A few more details:

- **Background threads (bio)** existed long before version 6: closing files, `fsync` for the AOF, freeing the memory of keys deleted with `UNLINK` (lazyfree).
- **io-threads** help when there are very many connections and syscalls eat all of the main thread's CPU. Redis 8 reworked the mechanism to make better use of multiple cores.

:::til[Redis 7.4 changed its license, and Valkey was born]{level=senior}
In March 2024, starting with 7.4, Redis moved from BSD to a dual RSALv2/SSPLv1 license, which is no longer open source by the OSI definition. The Linux Foundation, together with AWS, Google and many other companies, forked 7.2.4 as **Valkey** (BSD). Redis 8 (2025) added AGPLv3 as an option.

Ordinary users are barely affected. But when you choose a managed service (ElastiCache, Memorystore) or ship Redis inside a product, the license is a real question, and senior interviews sometimes ask about it to see whether you follow the ecosystem.
:::
::::

## 3. How Redis stores data

**Key idea:** the keyspace is a hash table; every value has a type and an encoding, compact when small, converted when large.

### 3.1. The keyspace is a hash table

Each database (16 by default, numbered 0–15; Cluster only uses 0) has a main **dict** (key → value) and an **`expires` dict** (key → expiry time, ms) holding only keys with a TTL.

```mermaid
flowchart LR
  DB[redisDb] --> D[dict: key -> redisObject]
  DB --> EX[expires: key -> unix ms]
  D --> O1[redisObject type=hash encoding=listpack]
  D --> O2[redisObject type=string encoding=int]
  EX --> T1[1735689600000]
```

Lookup is O(1) on average; the hash table **rehashes incrementally**, so no resize ever stops the server.

### 3.2. Encodings: compact when small, converted when large

A **listpack** is one contiguous byte array with no pointers: an O(N) scan, but small N sits snugly in the CPU cache, so it is fast and very compact.

```text
512 fields, listpack  -> MEMORY USAGE = 5,168 bytes
513 fields, hashtable -> MEMORY USAGE = 28,816 bytes
```

Adding **one** field makes memory grow **5.6 times**. Trick: replace 10 million keys `user:{id}:status` with hashes `user:status:{id / 1000}` of at most 512 fields each.

:::pitfall[One field longer than 64 bytes converts the whole hash to a hashtable]{level=mid}
The threshold has two conditions: the number of elements **and** the length of each value. A single 65-byte field converts the whole hash to `hashtable`, and it never goes back on its own, even if you delete that field. Verify with `OBJECT ENCODING` and `MEMORY USAGE` on real data.
:::

::::deep[redisObject, incremental rehashing, and the Redis 7.4 encoding table]
- The value is a `redisObject` carrying a type (string, list, hash...) and an encoding; one type can have several encodings.
- Incremental rehashing: when it grows, Redis keeps two tables side by side and every command moves a few buckets to the new one, unlike a giant Java `HashMap` resizing.
- A listpack is like a short list on a single sheet of paper: skimming it is faster than looking things up in an index. The measurement above is a hash with 512 fields (still a listpack) versus 513 fields (already a hashtable), with the same short contents.
- Grouping saves a lot because every top-level key pays for a dict entry, a `redisObject` and the key string.
- Long-field examples: a long description, a small JSON blob. Don't put long values into hashes you use to save memory.

The table shows what `OBJECT ENCODING` returns on Redis 7.4. The thresholds come from `CONFIG GET` on the Docker image without a config file; a `redis.conf` or a managed service may set different values, so check your own instance.

| Type | When small | When large | Default threshold (7.4) |
| --- | --- | --- | --- |
| String | `int` (integer), `embstr` (≤ 44 bytes) | `raw` | 44 bytes |
| List | `listpack` | `quicklist` (a linked list of listpacks) | `list-max-listpack-size -2` (8 KB per node) |
| Hash | `listpack` | `hashtable` | 512 fields, values ≤ 64 bytes |
| Set | `intset` (all integers), `listpack` | `hashtable` | 512 integers / 128 members |
| Sorted set | `listpack` | `skiplist` + dict | 128 members, values ≤ 64 bytes |

Before 7.0 Redis used `ziplist`. It had a "cascade update" problem: changing one element could force a chain of updates to the elements after it. listpack replaced it.
::::

### 3.3. SDS and the skiplist (3.4)

- **SDS (Simple Dynamic String)** replaces `\0`-terminated C strings: a header holds the length and capacity, so strings are **binary safe** (any byte, including `0`) with an O(1) length.
- A large sorted set uses **two** structures: a dict (member → score) so `ZSCORE` is O(1), and a **skiplist** by score so `ZRANGE` and `ZRANK` are O(log N).

```text
level 2:  1 ----------------- 9 ----------------- 31
level 1:  1 ------ 4 ------- 9 ------ 18 ------- 31
level 0:  1 - 2 -- 4 -- 6 -- 9 - 13 - 18 - 25 -- 31
```

::::deep[SDS and skiplist internals, and skiplists versus balanced trees]
A **skiplist** is a linked list with several levels of "express lanes": the bottom level holds every element in order, and each level above holds a random subset of the one below. A search starts at the top level, jumps as far as it can, then drops down.

**SDS in detail:**

- **Binary safe**: it can hold a `0` byte, so a string can contain images, protobuf, compressed data.
- **O(1) length** (`STRLEN`) instead of counting up to `\0`.
- **No buffer overflow on append**: `APPEND` checks the capacity and allocates more before writing. It over-allocates (doubling while small, adding 1 MB once large) so repeated appends don't realloc every time.
- `embstr` is an optimisation for short strings: the `redisObject` and the SDS live in **one** contiguous allocation (one cache line) instead of two.

**Skiplist in detail:** Redis promotes a node to the next level with probability 1/4, up to 32 levels. Why not a balanced tree? A skiplist is simpler to implement and debug, a range query is just walking forward on level 0, and every link stores a "span" so rank can be computed in O(log N).

:::tradeoff[Skiplist or balanced tree for ordered data]{level=senior}
- **Skiplist**: short implementation, insert/delete only touch local pointers (easy to make lock-free; Java has `ConcurrentSkipListMap`), natural range scans. The downside: complexity is a probabilistic expectation, not a hard guarantee, and each node carries many pointers.
- **Balanced tree** (red-black, AVL): a hard O(log N) guarantee and fewer pointers, but rotations are complex and hard to make concurrent.
- **B-tree**: wins when data lives on disk or when you want good cache-line use (many keys per node), which is why databases use B+trees for indexes.
- Redis picked a skiplist for its simplicity and because it needs rank by position; Java picked a red-black tree for `TreeMap` and a skiplist for the concurrent version.
:::
::::

## 4. How expired keys are removed

**Key idea:** not deleted the moment they expire: lazily when touched, actively by a sampling cycle 10 times per second.

`SET k v EX 60` writes `k` into the main dict and `k → now + 60000` into `expires`. When a command touches `k`, Redis checks `expires`: past due means delete and return `nil`.

| Way | What it does | Limit |
| --- | --- | --- |
| Lazy (passive) | Delete when a command touches the key | Never removes keys nobody reads |
| Active | `activeExpireCycle` takes a batch of 20 keys with a TTL, deletes expired ones; > 25% expired means repeat | Costs CPU |

In steady state, expired keys still in RAM hover around 25%. To clean harder, raise `active-expire-effort` (1–10, default 1).

:::pitfall[Many keys with the same TTL expiring at once make the expire cycle eat CPU and raise latency]{level=mid}
Load 1 million keys at midnight with the same `EX 3600` and at 1 a.m. they all expire together: the active cycle runs continuously, every `DEL` generates a replication command, and latency rises exactly when the cache is empty (a cache avalanche).

The fix: TTL jitter (`3600 + random(0..300)`), enable `lazyfree-lazy-expire`. See [the cache failures post](/en/posts/su-co-cache-avalanche-breakdown-penetration).
:::

::::deep[activeExpireCycle in detail, the 20,000-key experiment, replicas, and two common misconceptions]
**4.1. Checking for expiry.**

Look up `expires`: absent means no TTL, read normally; present and past due means delete it and respond as if it didn't exist (`nil`); present, not yet due, read normally. If Redis relied only on reads, "dead" keys nobody reads would occupy RAM forever, so it combines two approaches.

**4.2. Lazy (passive) and active expiration.**

The steps of the active cycle (run on every cron cycle):

1. Take a batch of keys with a TTL (20 keys by default) from `expires`.
2. Delete the expired keys in that batch.
3. If more than 25% of the sampled keys had expired (still a lot of garbage), repeat step 1; otherwise stop until the next cycle.
4. It has a time limit (about 25% of CPU time per cycle) so it doesn't block client commands. Besides this "slow" cycle there is a "fast" cycle of at most 1 ms that runs before each return to the event loop.

Experiment: write 20,000 keys with a 1-second TTL and never read any of them back. After 3 seconds `DBSIZE` dropped from 20,004 to 4, and `INFO stats` reported `expired_keys:20000` and `expire_cycle_cpu_milliseconds:11`. Nobody read them and they were still cleaned up, thanks to the active cycle.

:::pitfall[You often hear "expiring keys are stored in a ZSET" and "lazy expiration is asynchronous": neither is true for Redis]{level=mid}
Redis stores expiry times in a **dict** (`expires`), not a sorted set. The real change in Redis 7.0 is that the active cycle no longer samples purely at random but **walks the buckets** of `expires` with a cursor, so no region is skipped. A structure ordered by expiry time (ebuckets) only exists since 7.4, for **per-field TTLs in hashes** (`HEXPIRE`).

Lazy expiration is **synchronous** on the main thread by default; it only becomes asynchronous with `lazyfree-lazy-expire yes` (`no` by default in 7.4). For large values, enable lazyfree so memory is freed on a background thread.
:::

**4.3. Expiry on replicas and on restart.**

- **Replicas don't expire keys themselves.** When the master removes a key it generates a `DEL` and writes it to the replication stream and the AOF; the replica waits for that. Since 3.2, reading an expired key on a replica returns `nil` even though it isn't deleted yet, so clients don't see stale data; but memory is only freed once the `DEL` arrives.
- **A TTL is an absolute point in time** (unix ms): the master skips already-expired keys when loading an RDB, and changing the system clock makes keys expire earlier or later accordingly.

Avalanche: the active cycle sees more than 25% of each sample expired, so it runs continuously up to its time limit; every `DEL` may free memory synchronously. Latency rises exactly when the database is flooded.
::::

## 5. When memory is full

**Key idea:** at `maxmemory`, Redis follows `maxmemory-policy`; the default `noeviction` rejects writes (`OOM command not allowed`) while reads still work.

| Policy | Which key is dropped |
| --- | --- |
| `allkeys-*` / `volatile-*` | Any key / only keys with a TTL (the TTL family drops keys closest to expiry first) |
| LRU | **Approximate**: samples `maxmemory-samples` keys (5 by default), evicts the oldest |
| LFU | 8-bit logarithmic counter that decays over time |

:::tradeoff[Choose maxmemory-policy based on the instance's role]{level=mid}
- **Pure cache**: `allkeys-lru` or `allkeys-lfu`; losing a key is just a cache miss.
- **Data that must not be lost** (sessions, locks, queues, rate-limit counters): `noeviction` plus memory monitoring.
- **Mixing**: avoid; if you must, `volatile-lru`, with a TTL on every cache key and none on data keys.
:::

::::deep[Policy details, mixed instances and copy-on-write]
- The other policies drop keys by random, TTL, LRU or LFU; each family has an `allkeys-*` variant (every key) and a `volatile-*` variant (only keys with a TTL).
- Redis's LRU (drop the least recently used key) keeps no global linked list. LFU drops the least frequently used key.
- `allkeys-lru` fits access driven by recency; `allkeys-lfu` fits a long-lived set of popular keys, or frequent scans.
- Data that must not be lost: a clear write error beats silently losing a lock or a job.
- Mixing with `volatile-lru` is fragile, because one piece of code that forgets the TTL breaks it.
- With persistence on, set `maxmemory` about 25–40% below the machine's RAM to leave room for copy-on-write during `fork()`.
- The full table, a comparison with Caffeine's W-TinyLFU, and the `volatile-*` trap with keys that have no TTL are in [the cache failures post, section 7](/en/posts/su-co-cache-avalanche-breakdown-penetration).
::::

## Exercises

### Exercise 1: estimate memory for 10 million status flags

Task: store online/offline status for 10 million users (`user_id` values are contiguous integers). Option A: 10 million keys `online:{id}` with the value `1`. Option B: group them into hashes `online:{id / 500}` with `id % 500` as the field. Option C: one bitmap, `SETBIT online {id} 1`. Compare memory and operations.

::::deep[Solution to Exercise 1: comparing the three layouts]
- **A**: each top-level key costs roughly 50–70 bytes (dict entry, `redisObject`, an SDS for the key, the `int` value using a shared object), around 500–700 MB in total. Simple, with a TTL per key.
- **B**: 20,000 hashes, each with 500 short fields, still listpacks (below the 512 threshold), with only a few bytes per field. Around 50–80 MB in total, almost 10 times less. You lose per-user TTLs (unless you use `HEXPIRE` from 7.4), and the hashes must not cross the threshold.
- **C**: 10 million bits = 1.25 MB. The smallest by far, countable with `BITCOUNT`, but it stores exactly 1 bit, has no TTL, and `user_id` must be dense (with sparse, large ids the bitmap grows to the largest id).

How to verify: load 100,000 entries with each option, compare `INFO memory` (`used_memory`) before and after, and scale up. Don't trust estimates without measuring, because the overhead depends on the version and the allocator (jemalloc).
::::

### Exercise 2: diagnose Redis latency that spikes every hour

Task: Redis p99 is normally 1 ms, but right at the top of every hour it jumps to 80 ms for a few seconds. List hypotheses and how to check them.

::::deep[Solution to Exercise 2: four hypotheses and how to check them]
1. **Many keys expiring at once** (a job that fills the cache at the top of the hour with a round 1-hour TTL). Check `INFO stats` → `expired_keys` jumping at exactly that time; fix with TTL jitter and `lazyfree-lazy-expire yes`.
2. **Scheduled RDB snapshots** (`save 3600 1`): `fork()` of a process with tens of GB takes tens of ms and blocks the main thread. Check `INFO persistence` → `latest_fork_usec`; fix with smaller instances, disabling THP (transparent huge pages), or snapshotting only on a replica.
3. **A cron job running O(N) commands** (a report using `KEYS`, a large `SMEMBERS`). Check `SLOWLOG GET 20`; fix with `SCAN`.
4. **AOF rewrite** also calls `fork()`, and an `fsync` stuck on a busy disk makes the main thread wait. Check `aof_rewrite_in_progress` and the log line "Asynchronous AOF fsync is taking too long".

Enable `LATENCY MONITOR` (`CONFIG SET latency-monitor-threshold 10`) and then run `LATENCY DOCTOR` to let Redis summarise the causes itself.
::::

## Remember

- [ ] Explain why Redis's bottleneck is the network and memory, not the CPU.
- [ ] Say precisely what is single-threaded (command execution) and what isn't (io-threads, bio threads, `fork()`).
- [ ] Know why one O(N) command slows every client, and use `SCAN` instead of `KEYS *`.
- [ ] Explain listpack and why crossing the threshold makes memory jump.
- [ ] Describe the two ways expired keys are removed, and spread TTLs with jitter.
- [ ] Know when to choose `allkeys-*` or `noeviction`.

## Useful phrases for interviews

- "Redis is in-memory, so the bottleneck is usually the network or memory, not the CPU."
- "Commands run on a single thread, which is exactly why every command is atomic without any locking."
- "With epoll, one event loop only touches the sockets that are actually ready."
- "io-threads only parallelise socket reads and writes; command execution stays on the main thread."
- "One slow O(N) command shows up as tail latency for every client, so I'd use SCAN instead of KEYS."
- "A small hash uses the listpack encoding and converts to a real hash table once it crosses the threshold, and it never converts back."
- "Expired keys are removed lazily on access and actively by a sampling cycle that runs ten times per second."
- "I'd add jitter to TTLs so a million keys don't expire in the same second."
- "For a pure cache I'd pick allkeys-lru or allkeys-lfu; for data that must not be lost, noeviction plus alerting."
- "Leave headroom below maxmemory for copy-on-write when the server forks for a snapshot."
