---
title: "Redis internals: why it is fast, how it stores data and how it removes expired keys"
description: "Redis runs commands on one thread and still handles hundreds of thousands of them per second: the event loop and I/O multiplexing, io-threads since version 6, a keyspace that is a hash table, compact encodings (listpack, intset, skiplist), SDS, and the two ways expired keys get removed. Plus a comparison with Memcached and the places where the slides get it wrong."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [redis, event-loop, io-multiplexing, redis-encoding, key-expiration, memcached]
---

> **Redis** series: **1. Redis internals: why it is fast** · [2. Persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster) · [3. Choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te)

Almost every backend interview includes some version of "Redis is single-threaded, so how can it be fast?". Answering "because it runs in RAM" gets you half the points. The other half is about how Redis organises its event loop, how it stores keys, and how it cleans up expired keys without stalling itself. Understanding these also explains why a single `KEYS *` or a `DEL` on a huge key can freeze the whole system.

This is part 1 of the Redis series. Part 2 covers durability and scaling (RDB, AOF, replication, Sentinel, Cluster); part 3 covers choosing data structures for real problems. Cache failures (avalanche, hot keys, big keys, eviction) already have [their own post](/en/posts/su-co-cache-avalanche-breakdown-penetration), so they only come up here when needed.

All numbers in this post were measured on Redis 7.4 running in Docker with the default configuration.

## 1. What Redis is, and how it differs from Memcached

Redis is an open-source key-value store that **lives in memory**. What sets it apart from a hash map behind a socket is that values have **types**: string, list, hash, set, sorted set, stream, bitmap, HyperLogLog, geo. Each type has its own commands that run on the server, so instead of pulling a whole list into the app to add one element, you send `RPUSH`. On top of that you get transactions (`MULTI/EXEC`), Lua scripts and functions, pub/sub, persistence, replication, clustering, and eviction policies for when memory runs out.

Memcached is the usual point of comparison. Both are in-memory, both support TTLs, and both are very fast. The real differences:

| | Redis | Memcached |
| --- | --- | --- |
| Command execution model | One thread runs commands (optional extra I/O threads since 6) | Multi-threaded |
| Data types | Many types, operated on by the server | Byte strings only |
| Persistence | RDB, AOF | None |
| Replication, failover | Yes (replicas, Sentinel, Cluster) | Not built in |
| Spreading data over nodes | Redis Cluster (the server knows about slots) | The client hashes keys itself (consistent hashing) |
| Value size limit | 512 MB per string | 1 MB per item by default |
| Extra features | Lua, transactions, pub/sub, streams | Almost none |

:::pitfall[The slides say "Memcached has no cluster" and "Redis gets slow past 16 GB": both need correcting]{level=mid}
Memcached has no **server-side** cluster, but it has long been spread across many nodes with client-side consistent hashing; Facebook runs it on thousands of servers. So "no cluster" does not mean "can't scale", it means no built-in replication or failover. As for 16 GB, it is not a hard limit in Redis. What actually hurts when an instance gets too big: `fork()` for snapshots and AOF rewrites costs time and copy-on-write memory, restarting or syncing a new replica takes many minutes, and a single command thread is still a single thread. That is why people split data into several moderately sized shards, not because RAM crosses some magic number.
:::

:::tradeoff[Redis or Memcached for caching]{level=mid}
- **Memcached**: a pure byte-string cache with small values, when you want to use many cores on one machine and can accept losing everything on restart. Simple, with little to misconfigure.
- **Redis**: when you need data structures (counters, rankings, queues, sets), replicas and failover, persistence, or one tool for many jobs. The price is having to understand more: eviction, persistence, cluster mode.
- Most Java/Spring teams pick Redis because Spring Data Redis, Spring Cache and Redisson are all ready to use. These days the usual reason to choose Memcached is a legacy system that already uses it.
:::

## 2. Why Redis is fast

### 2.1. The bottleneck is not the CPU

A `GET` on an in-memory hash table costs a few hundred nanoseconds of CPU. A network round-trip inside one data center costs roughly 100–500 microseconds. So most of the time in a Redis request is spent on the **network** and on **socket read/write syscalls**, not on running the command. When Redis hits its ceiling, it is usually because of:

- **Memory**: the data no longer fits in RAM, so keys get evicted or writes fail with OOM.
- **Network bandwidth**: large values times the read rate saturate the network card (big keys).
- **One slow command blocking everyone**: an O(N) command on a large collection, a long Lua script.

The CPU only becomes the bottleneck with a very large number of connections sending small commands, and even then the CPU-hungry part is reading and writing sockets, which is exactly what io-threads in version 6 were introduced to offload.

### 2.2. Four reasons

1. **Data lives in RAM**: there is no disk seek on the read path. Persistence (if enabled) runs in a child process or as appends.
2. **One thread runs commands**: no locks on data structures, no context switches between competing threads, no race conditions inside the server. Every command is naturally atomic, so `INCR` is safe without anything extra.
3. **I/O multiplexing**: one thread watches tens of thousands of sockets at once with `epoll` (Linux) or `kqueue` (macOS/BSD) and only handles the sockets that have data ready.
4. **Optimised data structures**: small collections are stored as compact contiguous memory (listpack, intset), large ones switch to structures with good complexity (hash table, skiplist). Section 3 goes into detail.

### 2.3. What the event loop looks like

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

Each iteration: ask the kernel "which sockets are ready", read the commands, run them, queue the replies in a buffer, send them, then run periodic jobs (`serverCron` at a frequency of `hz`, 10 times per second by default: active expiry of keys, hash table resizing, statistics). Because only one thread runs commands, **every command is queued serially**. A command that takes 200 ms means every other client waits 200 ms.

:::pitfall[An O(N) command on a large collection blocks all of Redis, not just the client that called it]{level=mid}
`KEYS *`, `SMEMBERS` on a set with a million members, `HGETALL` on a giant hash, `SUNION` of two large sets, `LRANGE 0 -1`, a synchronous `FLUSHALL`, or a Lua script with a long loop all run on the one and only thread. Meanwhile every other request (even a tiny `GET`) waits, the p99 latency of the whole system spikes and clients may time out en masse. Use `SCAN`/`HSCAN`/`SSCAN` to iterate in chunks, disable dangerous commands with ACLs (`-@dangerous`), and watch `SLOWLOG GET` and `LATENCY DOCTOR`.
:::

### 2.4. What "single-threaded" means precisely

The slides say "since 6.0 Redis is no longer single-threaded: the main thread runs commands, other threads handle persistence and network I/O". The idea is right, but in an interview you should be more precise:

- **Command execution is still single-threaded**, even in Redis 7. This is what guarantees each command is atomic.
- **Background threads (bio)** existed long before version 6: closing files, `fsync` for the AOF, freeing the memory of keys deleted with `UNLINK` (lazyfree).
- **io-threads** (6.0) is optional and off by default (`io-threads 1`). When enabled, Redis uses extra threads to read/parse requests and write replies to sockets, while commands still run on the main thread. It helps when there are very many connections and syscalls eat all of the main thread's CPU. Redis 8 reworked this mechanism to make better use of multiple cores.
- **Persistence does not use threads but child processes**: `BGSAVE` and AOF rewrites call `fork()`. Details in [part 2](/en/posts/redis-persistence-replication-cluster).

If you want to use many cores for running commands, the traditional approach is to run several Redis instances on one machine (one shard each), or to use Redis Cluster.

:::til[Redis 7.4 changed its license, and Valkey was born]{level=senior}
In March 2024, starting with 7.4, Redis moved from BSD to a dual RSALv2/SSPLv1 license, which is no longer open source by the OSI definition. The Linux Foundation, together with AWS, Google and many other companies, forked 7.2.4 as **Valkey** (BSD). Redis 8 (2025) added AGPLv3 as an option. For ordinary users almost nothing changes, but when you choose a managed service (ElastiCache, Memorystore) or ship Redis inside a product, the license is a real question, and senior interviews sometimes ask about it to see whether you follow the ecosystem.
:::

## 3. How Redis stores data

### 3.1. The keyspace is a hash table

Each Redis database (16 by default, numbered 0–15; Cluster only uses 0) has:

- a main **dict**: key → value,
- an **`expires` dict**: key → expiry time (ms), holding only keys with a TTL.

```mermaid
flowchart LR
  DB[redisDb] --> D[dict: key -> redisObject]
  DB --> EX[expires: key -> unix ms]
  D --> O1[redisObject type=hash encoding=listpack]
  D --> O2[redisObject type=string encoding=int]
  EX --> T1[1735689600000]
```

Looking up a key is O(1) on average. The value is a `redisObject` that carries a **type** (string, list, hash...) and an **encoding** (how it is stored underneath). One type can have several encodings; Redis converts automatically as the data grows.

Redis's hash table **rehashes incrementally**: when it grows, it keeps two tables side by side and every command that touches it moves a few buckets to the new table, so there is never a single resize that stops the server, like when a giant Java `HashMap` resizes.

### 3.2. Encodings: compact when small, converted when large

The table below shows what `OBJECT ENCODING` returns on Redis 7.4; the thresholds come from `CONFIG GET` on the Docker image without a config file, so check them on your own instance, since a `redis.conf` or a managed service may set different values:

| Type | When small | When large | Default threshold (7.4) |
| --- | --- | --- | --- |
| String | `int` (integer), `embstr` (≤ 44 bytes) | `raw` | 44 bytes |
| List | `listpack` | `quicklist` (a linked list of listpacks) | `list-max-listpack-size -2` (8 KB per node) |
| Hash | `listpack` | `hashtable` | 512 fields, values ≤ 64 bytes |
| Set | `intset` (all integers), `listpack` | `hashtable` | 512 integers / 128 members |
| Sorted set | `listpack` | `skiplist` + dict | 128 members, values ≤ 64 bytes |

A **listpack** is one contiguous byte array with the elements packed back to back and no pointers. Finding a field is a linear O(N) scan, but for small N with the data sitting snugly in the CPU cache it is faster than a hash table, and it uses far less memory. (Before 7.0 Redis used `ziplist`, which had a "cascade update" problem where changing one element could force a chain of updates to the elements after it; listpack replaced it.)

I measured a hash with 512 fields (still a listpack) and one with 513 fields (already converted to a hashtable), with the same short contents:

```text
512 fields, listpack  -> MEMORY USAGE = 5,168 bytes
513 fields, hashtable -> MEMORY USAGE = 28,816 bytes
```

Adding **one** field makes memory grow **5.6 times**. That is why a classic trick still works: instead of 10 million keys `user:{id}:status`, group them into small hashes `user:status:{id / 1000}` with at most 512 fields each, and you save a lot of memory (every top-level key pays the overhead of a dict entry, a `redisObject` and the key string).

:::pitfall[One field longer than 64 bytes converts the whole hash to a hashtable]{level=mid}
The listpack threshold has two conditions: the number of elements **and** the length of each value. Writing a single field with a 65-byte value (a long description, a small JSON blob) converts the whole hash to `hashtable`, and it never goes back to listpack on its own, even if you delete that field. If your capacity estimate relies on "small hashes are compact", verify it with `OBJECT ENCODING` and `MEMORY USAGE` on real data, and don't put long values into hashes you use to save memory.
:::

### 3.3. SDS: Redis's string type

Redis does not use `\0`-terminated C strings but **SDS (Simple Dynamic String)**: a header holding the used length and the allocated capacity, followed by the bytes.

- **Binary safe**: it can hold a `0` byte, so a string can contain images, protobuf, compressed data.
- **O(1) length** (`STRLEN`) instead of counting up to `\0`.
- **No buffer overflow on append**: `APPEND` checks the capacity and allocates more before writing. It over-allocates (doubling while small, adding 1 MB once large) so repeated appends don't realloc every time.

`embstr` is an optimisation for short strings: the `redisObject` and the SDS live in **one** contiguous allocation (one cache line) instead of two.

### 3.4. The skiplist behind sorted sets

A large sorted set uses **two** structures at once: a dict (member → score) so `ZSCORE` is O(1), and a **skiplist** ordered by score so `ZRANGE` and `ZRANK` are O(log N).

A skiplist is a linked list with several levels of "express lanes": the bottom level contains every element in order, and each level above contains a random subset of the level below (Redis uses a probability of 1/4, with at most 32 levels). A search starts at the highest level, jumps as far as it can, then drops down a level.

```text
level 2:  1 ----------------- 9 ----------------- 31
level 1:  1 ------ 4 ------- 9 ------ 18 ------- 31
level 0:  1 - 2 -- 4 -- 6 -- 9 - 13 - 18 - 25 -- 31
```

Why not a balanced tree? A skiplist is simpler to implement and debug, a range query is just walking forward on level 0, and every link stores a "span" so the rank can be computed in O(log N).

:::tradeoff[Skiplist or balanced tree for ordered data]{level=senior}
- **Skiplist**: short implementation, insert/delete only touch local pointers (easy to make lock-free; Java has `ConcurrentSkipListMap`), natural range scans. The downside: the complexity is a probabilistic expectation rather than a hard guarantee, and each node carries many pointers.
- **Balanced tree** (red-black, AVL): a hard O(log N) guarantee and fewer pointers, but rotations are complex and hard to make concurrent.
- **B-tree**: wins when data lives on disk or when you want to make good use of cache lines (many keys per node), which is why databases use B+trees for indexes.
- Redis picked a skiplist for its simplicity and because it needs rank by position; Java picked a red-black tree for `TreeMap` and a skiplist for the concurrent version.
:::

## 4. How expired keys are removed

### 4.1. Checking for expiry

`SET k v EX 60` writes `k` into the main dict and `k → now + 60000` into the `expires` dict. When a command touches `k`, Redis looks it up in `expires`:

- not in `expires`: the key has no TTL, read it normally;
- present, and the expiry time has passed: the key **has expired**, so delete it and respond as if it didn't exist (`nil`);
- present, not yet due: read it normally.

But what if nobody reads `k` again? If Redis relied only on reads, "dead" keys would occupy RAM forever. So Redis combines two approaches.

### 4.2. Lazy (passive) and active expiration

**Lazy**: as above, delete when someone touches the key. Cheap, but a key nobody reads will never be deleted this way.

**Active**: on every cron cycle (`hz`, 10 times per second by default), the `activeExpireCycle` function:

1. Takes a batch of keys with a TTL (20 keys by default) from `expires`.
2. Deletes the expired keys in that batch.
3. If more than 25% of the sampled keys had expired, meaning there is still a lot of garbage, it repeats step 1; otherwise it stops until the next cycle.
4. It has a time limit (about 25% of CPU time per cycle) so it doesn't block client commands. Besides this "slow" cycle there is also a "fast" cycle of at most 1 ms that runs before each return to the event loop.

The 25% threshold means that in steady state, the share of keys that have expired but are still sitting in memory hovers around that level. You can push harder with `active-expire-effort` (1–10, default 1), at the cost of CPU.

I tried it: write 20,000 keys with a 1-second TTL and never read any of them back. After 3 seconds `DBSIZE` dropped from 20,004 to 4, and `INFO stats` reported `expired_keys:20000` and `expire_cycle_cpu_milliseconds:11`. Nobody read them and they were still cleaned up, thanks to the active cycle.

:::pitfall[The slides say "expiring keys are stored in a ZSET" and "lazy expiration is asynchronous": neither is true for Redis]{level=mid}
Redis stores key expiry times in a **dict** (`expires`), not in a sorted set. The real change in Redis 7.0 is that the active cycle no longer samples purely at random but **walks the buckets** of `expires` with a cursor, so no region is skipped. A structure ordered by expiry time (ebuckets) only appeared in 7.4, for **per-field TTLs in hashes** (`HEXPIRE`). And lazy expiration is **synchronous** on the main thread by default; it only becomes asynchronous with `lazyfree-lazy-expire yes` (`no` by default in 7.4). For large values, enable lazyfree so memory is freed on a background thread.
:::

### 4.3. Expiry on replicas and on restart

- **Replicas don't expire keys themselves**. They wait for the master to send a `DEL` (the master generates a `DEL` when it removes an expired key and writes it to the replication stream and the AOF). Since 3.2, when you read a key on a replica that is past its expiry, the replica returns `nil` even though it hasn't deleted it yet, so clients don't see stale data; but the memory is only freed once the master sends the `DEL`.
- **A TTL is an absolute point in time** (unix ms): the master skips already-expired keys when loading an RDB, and changing the system clock makes keys expire earlier or later accordingly.

:::pitfall[Many keys with the same TTL expiring at once make the expire cycle eat CPU and raise latency]{level=mid}
Load 1 million keys at midnight with the same `EX 3600` and at 1 a.m. they all expire together. The active cycle sees more than 25% of each sample expired, so it runs continuously up to its time limit, every `DEL` generates a replication command, and memory may be freed synchronously. Latency rises exactly when the cache is empty and the database is flooded (a cache avalanche). Spread TTLs with jitter (`3600 + random(0..300)`) and enable `lazyfree-lazy-expire`. See also [the cache failures post](/en/posts/su-co-cache-avalanche-breakdown-penetration).
:::

## 5. When memory is full

When data reaches `maxmemory`, Redis follows `maxmemory-policy`. The default is `noeviction`: write commands are rejected with `OOM command not allowed`, while reads still work. The other families are random, TTL (drop keys closest to expiry first), LRU and LFU, each with an `allkeys-*` variant (considers every key) and a `volatile-*` variant (only keys with a TTL). Redis's LRU is **approximate**: it samples `maxmemory-samples` keys (5 by default) and evicts the oldest, without keeping a global linked list. LFU uses an 8-bit logarithmic counter that decays over time. The full table, a comparison with Caffeine's W-TinyLFU, and the `volatile-*` trap with keys that have no TTL are in [the cache failures post, section 7](/en/posts/su-co-cache-avalanche-breakdown-penetration).

:::tradeoff[Choose maxmemory-policy based on the instance's role]{level=mid}
- **Pure cache**: `allkeys-lru` (access patterns driven by recency) or `allkeys-lfu` (a long-lived set of popular keys, or frequent scans). Losing a key is just a cache miss.
- **Redis holding data that must not be lost** (sessions, locks, queues, rate-limit counters): `noeviction` plus memory monitoring. A clear write error is better than silently losing a lock or a job.
- **Mixing both on one instance**: avoid it. If you must, use `volatile-lru` and make sure **every** cache key has a TTL and the data keys don't. This is fragile, because one piece of code that forgets the TTL breaks it.
- Set `maxmemory` about 25–40% below the machine's RAM if persistence is on, to leave room for copy-on-write during `fork()`.
:::

## Exercises

### Exercise 1: estimate memory for 10 million status flags

Task: store online/offline status for 10 million users (`user_id` values are contiguous integers). Option A: 10 million keys `online:{id}` with the value `1`. Option B: group them into hashes `online:{id / 500}` with `id % 500` as the field. Option C: one bitmap, `SETBIT online {id} 1`. Compare memory and operations.

Solution:

- **A**: each top-level key costs roughly 50–70 bytes (dict entry, `redisObject`, an SDS for the key, the `int` value using a shared object), around 500–700 MB in total. Simple, with a TTL per key.
- **B**: 20,000 hashes, each with 500 short fields, still listpacks (below the 512 threshold), with only a few bytes per field. Around 50–80 MB in total, almost 10 times less. You lose per-user TTLs (unless you use `HEXPIRE` from 7.4), and the hashes must not cross the threshold.
- **C**: 10 million bits = 1.25 MB. The smallest by far, countable with `BITCOUNT`, but it stores exactly 1 bit, has no TTL, and `user_id` must be dense (with sparse, large ids the bitmap grows to the largest id).

How to verify: load 100,000 entries with each option, compare `INFO memory` (`used_memory`) before and after, and scale up. Don't trust estimates without measuring, because the overhead depends on the version and the allocator (jemalloc).

### Exercise 2: diagnose Redis latency that spikes every hour

Task: Redis p99 is normally 1 ms, but right at the top of every hour it jumps to 80 ms for a few seconds. List hypotheses and how to check them.

Solution:

1. **Many keys expiring at once** (a job that fills the cache at the top of the hour with a round 1-hour TTL). Check `INFO stats` → `expired_keys` jumping at exactly that time; fix with TTL jitter and `lazyfree-lazy-expire yes`.
2. **Scheduled RDB snapshots** (`save 3600 1`): `fork()` of a process with tens of GB takes tens of ms and blocks the main thread. Check `INFO persistence` → `latest_fork_usec`; fix with smaller instances, disabling THP (transparent huge pages), or snapshotting only on a replica.
3. **A cron job running O(N) commands** (a report using `KEYS`, a large `SMEMBERS`). Check `SLOWLOG GET 20`; fix with `SCAN`.
4. **AOF rewrite** also calls `fork()`, and an `fsync` stuck on a busy disk makes the main thread wait. Check `aof_rewrite_in_progress` and the log line "Asynchronous AOF fsync is taking too long".

Enable `LATENCY MONITOR` (`CONFIG SET latency-monitor-threshold 10`) and then run `LATENCY DOCTOR` to let Redis summarise the causes itself.

## Interview questions

### Junior

:::interview[What is Redis and what is it typically used for?]{level=junior}
An in-memory key-value store whose values have types (string, list, hash, set, sorted set, stream...) with commands that run on the server. It is used as a cache, for session storage, counters and rate limiting, leaderboards, lightweight queues and distributed locks. It has persistence and replication, but it usually isn't the primary store for critical data.
:::

:::interview[Why is Redis fast even though it is single-threaded?]{level=junior}
The data is in RAM, so each command costs only a few hundred nanoseconds of CPU; the bottleneck is the network and memory, not the CPU. One thread means no locks and no context switches, and every command is naturally atomic. I/O multiplexing (`epoll`) lets one thread serve tens of thousands of connections. And the data structures are optimised (listpack for small collections, skiplists, a hash table that rehashes incrementally).
:::

:::interview[How do key TTLs work? Is an expired key deleted immediately?]{level=junior}
Not immediately. Redis records the expiry time in the `expires` dict. A key is deleted when a command touches it and finds it past its expiry (lazy), or when the active cycle, running 10 times per second, samples keys with a TTL and deletes the expired ones, repeating if more than 25% of the sample had expired. Readers never see an expired key, but its memory may not be freed right away.
:::

### Mid

:::interview[Is Redis 6 and later still single-threaded?]{level=mid}
Command execution is still single-threaded. Background threads for closing files, fsync and freeing memory (lazyfree) existed before version 6. Version 6 added optional io-threads (off by default) to read/parse requests and write replies to sockets in parallel. Persistence uses child processes via `fork()`, not threads. To use multiple cores for running commands, you run several instances or use Cluster.
:::

:::interview[What is the encoding of a Redis hash, and why does it matter?]{level=mid}
A small hash (by default ≤ 512 fields in 7.4, with each value ≤ 64 bytes) is stored as a listpack: a contiguous byte array, scanned linearly but very compact. Past the threshold it converts to a hashtable, memory can grow 5–6 times (I measured 5 KB → 28 KB when adding the 513th field), and it never converts back. Knowing this lets you group small keys into hashes to save memory and avoid putting long values into hashes.
:::

:::interview[Why is `KEYS *` banned in production? What do you use instead?]{level=mid}
`KEYS` walks the whole keyspace in O(N) on the single command thread; with millions of keys it can block Redis for seconds and every other client times out. Use `SCAN` with `MATCH` and `COUNT` instead: it iterates with a cursor, a little at a time, and you accept that you may see duplicates or miss keys that change during the scan. Even better is a design that never needs to find keys by pattern (keep an index in a set).
:::

:::interview[What happens when Redis runs out of memory?]{level=mid}
It depends on `maxmemory-policy`. The default `noeviction` rejects writes with an OOM error while reads keep working. With `allkeys-lru/lfu`, Redis evicts keys using approximate (sampled) LRU/LFU; with `volatile-*`, it only evicts keys that have a TTL. A cache should use `allkeys-*`; an instance holding data that must not be lost (locks, queues) should use `noeviction` and be kept separate.
:::

### Senior

:::interview[Design Redis usage to keep p99 latency consistently low. What do you pay attention to?]{level=senior}
No O(N) commands on large collections (use SCAN, cap collection sizes, enforce with ACLs); no big keys, and use UNLINK/lazyfree; spread TTLs so keys don't expire all at once; moderately sized instances so `fork()` is fast, THP disabled, RAM left for copy-on-write; AOF `everysec` on a dedicated disk; pipelining/MGET instead of many round-trips; short client timeouts and a sensible pool. Monitor SLOWLOG, LATENCY DOCTOR, `latest_fork_usec`, `expired_keys`, `evicted_keys` and `mem_fragmentation_ratio`.
:::

:::interview[Why do sorted sets use a skiplist instead of a balanced tree?]{level=senior}
A skiplist is simpler to implement and maintain, insert/delete only change local pointers, a range scan just walks forward on the bottom level, and adding a "span" to each link gives you rank in O(log N). The complexity is equivalent to a tree (expected, not a hard guarantee). The sorted set also keeps a dict so `ZSCORE` is O(1). Small sets (≤ 128 members) use a listpack to stay compact.
:::

:::interview[Can a replica read a key that has already expired? When is the memory on the replica freed?]{level=senior}
Since Redis 3.2, a replica checks the expiry time on read and returns `nil` for an expired key, so clients don't see stale data. But the replica doesn't delete it on its own; it waits for the master to generate a `DEL` (when the master expires the key lazily or actively) through the replication stream. So replica memory can be slightly higher than the master's, and if the clocks between machines drift a lot, results can differ.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
