---
title: "Redis internals: why it is fast, how it stores data and how it removes expired keys"
description: "Why Redis runs commands on one thread and still handles hundreds of thousands per second, and why one KEYS * can freeze the whole system. The event loop, io-threads (rewritten in Redis 8), compact encodings, the two ways expired keys are removed, eviction policies, Redis 8 and Valkey; how to review Redis code written by AI."
date: 2026-11-18
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [redis, event-loop, io-multiplexing, redis-encoding, key-expiration, memcached, valkey]
---

> **Redis** series: **1. Redis internals: why it is fast** · [2. Persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster) · [3. Choosing data structures for real problems](/en/posts/redis-cau-truc-du-lieu-thuc-te)

:::summary
```mermaid
flowchart LR
  C["Every client"] --> L["One command thread"]
  L --> F["O(1) commands: everyone is fast"]
  L --> S["O(N) commands: everyone waits"]
```

- Redis's bottleneck is network and memory, not CPU: a `GET` costs a few hundred ns of CPU, a network round trip 100–500 µs.
- Command execution is still **single-threaded**, even in Redis 8: no locks, every command is atomic. io-threads only read/write sockets.
- Trap number one: one O(N) command (`KEYS *`, `HGETALL` on a huge hash) blocks **every** client. Use `SCAN`.
- Small collections are stored compactly (listpack, intset); past a threshold they switch to a hashtable for good, using 4–5x the memory.
- Expired keys are removed when read, or by a sampling loop 10 times a second; many keys sharing a TTL cause latency spikes.

**Read on if:** you're about to review AI-written code with `keys()`, `HGETALL` or fixed TTLs.
:::

::::sheet
### What Redis is
An **in-memory key-value store** whose values have **types** (string, list, hash, set, sorted set, stream; since Redis 8 also JSON, time series, vector sets) with commands that run on the server. Memcached stores only byte strings, multi-threaded.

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
**Command execution is still one thread**, even in Redis 8: no locks, every command is atomic. The price: one slow command makes **every** client wait.

- io-threads: only parallel socket I/O, off by default; Redis 8 rewrote the mechanism.
- Persistence uses a child process via `fork()`.
- `KEYS *`, `HGETALL` on a giant hash block all: use `SCAN`.
- Need more cores: run several instances or Redis Cluster.

### Small is compact, big converts
Small collections use **listpack** (one contiguous byte array, no pointers). Past the threshold they convert for good to a hashtable.

```text
Redis 7.4: 512 fields listpack 5,168 B -> 513 fields hashtable 28,816 B (5.6×)
Redis 8.x: 512 fields listpack 5,958 B -> 513 fields hashtable 23,445 B (3.9×)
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
- Is Redis 6 and later still single-threaded? → Commands yes; io-threads only handle sockets.
- What happens when memory is full? → Default `noeviction` rejects writes, reads still work.
### Common mistakes
- Running `KEYS *` in production and blocking Redis for seconds.
- One field over 64 bytes turns the whole hash into a hashtable.
- Many keys with the same TTL expiring together: latency spikes, cache avalanche.
::::

## 1. The problem

A Redis cache with 8 million keys, `GET` p99 at 0.4 ms. A session-cleanup job at 2 a.m. calls `KEYS session:*`: Redis freezes for 2.1 seconds and 1,200 requests time out. CPU stays under 15%, and Redis logs no errors.

## 2. Key idea

Redis runs every command **one after another on one thread**. Like a single, very fast cashier: one slow customer and the whole line waits.

| Why it's fast | The price |
| --- | --- |
| Data lives in RAM | it must fit in RAM; when full, evict or refuse writes |
| One command thread: no locks, `INCR` is atomic for free | one O(N) command raises **every** client's p99 |
| I/O multiplexing (`epoll`): only handles sockets with data | more cores for commands means more instances or Cluster |
| Compact encodings (listpack, intset) for small collections | past the threshold memory jumps and never shrinks back |

**io-threads** (off by default) only read and write sockets; persistence runs in a **child process** after `fork()`; background threads handle AOF `fsync` and freeing memory for `UNLINK`.

### 2.1 What to use to avoid blocking?

| Tool | Use when | Don't use when |
| --- | --- | --- |
| `SCAN`, `HSCAN`, `SSCAN` in batches | iterating many keys or a big collection | you need an exact snapshot (SCAN may return duplicates) |
| Group small keys into hashes of ≤ 512 fields | millions of small values of one kind | each value needs its own TTL (unless `HEXPIRE`) |
| TTLs with jitter | loading caches in bulk | keys must expire at one exact moment |
| `UNLINK`, `lazyfree-lazy-*` | deleting large values | memory must be freed within the command |
| `allkeys-lru`/`allkeys-lfu` | pure caches: a lost key is just a miss | sessions, locks, queues: `noeviction`, a separate instance |

A hash's encoding threshold: at most 512 fields **and** every value ≤ 64 bytes. 512 short fields is 5 KB; one more field is 28 KB (Redis 7.4).

## 3. In Java

```java
// Wrong: KEYS walks the whole keyspace on the single command thread
// Set<String> keys = redis.keys("session:*");

// Right: SCAN in batches of 500, delete with UNLINK (freed on a background thread)
var opts = ScanOptions.scanOptions().match("session:*").count(500).build();
try (Cursor<String> cursor = redis.scan(opts)) {
    List<String> batch = new ArrayList<>(500);
    while (cursor.hasNext()) {
        batch.add(cursor.next());
        if (batch.size() == 500) { redis.unlink(batch); batch.clear(); }
    }
    if (!batch.isEmpty()) redis.unlink(batch);
}

// TTL with jitter so 1 million keys don't all expire in the same second
Duration ttl = Duration.ofSeconds(3600 + ThreadLocalRandom.current().nextInt(300));
redis.opsForValue().set(key, json, ttl);
```

`redis` is a `StringRedisTemplate`. Other languages: Go `go-redis` has a `Scan` iterator; Node.js `ioredis` has `scanStream`; Python has `scan_iter`.

::::deep[Key expiry, Redis 8 and Valkey]
- **Expiry**: keys with a TTL live in the `expires` dict. They're removed **lazily** when a command touches them, and **actively** by the `serverCron` loop (default `hz 10`) sampling keys with TTLs. Millions of keys expiring together make the active loop work hard and latency spikes; `SLOWLOG` doesn't show it because it isn't a client command.
- **Diagnosis**: `SLOWLOG GET`, `LATENCY DOCTOR` (after `CONFIG SET latency-monitor-threshold 10`), `INFO persistence` → `latest_fork_usec`. Block dangerous commands with the ACL `-@dangerous`.
- **Oversized instances** aren't slow because of some RAM threshold, but because `fork()` and replica sync take long. Use several moderate shards.
- **Redis 8** folds JSON, time series, probabilistic types and the query engine into the main release and adds an AGPLv3 licence. **Valkey** (a BSD fork of 7.2.4 under the Linux Foundation) is offered on ElastiCache and Memorystore. Both are compatible on core commands up to 7.2; each side's new features aren't.
- **Memcached** is multi-threaded, byte strings only, with no built-in persistence or failover; nodes are split by client-side consistent hashing.
::::

## 4. Working with AI

**Delegate to AI:** converting `keys()` to `scan()`, scripts that load test data to measure `MEMORY USAGE`, reading `INFO` output.

**Check yourself:**

- [ ] No `keys()`, `KEYS *` or synchronous `FLUSHALL` in production code.
- [ ] No `HGETALL`, `SMEMBERS`, `LRANGE 0 -1` on collections that can grow large.
- [ ] Bulk-loaded TTLs have jitter; large values are deleted with `UNLINK`.
- [ ] Caches and data that mustn't be lost (locks, sessions) don't share an `allkeys-lru` instance.

## 5. Exercises

### Exercise 1: Review a "light, hourly" cart-cleanup job

Production has 3 million carts, one hash each. Find the bugs and fix them.

```java
@Scheduled(cron = "0 0 * * * *")
void cleanAbandonedCarts() {
    Set<String> keys = redis.keys("cart:*");
    for (String key : keys) {
        Map<Object, Object> cart = redis.opsForHash().entries(key);
        if (isAbandoned(cart)) redis.delete(key);
    }
}
```

::::deep[Solution to Exercise 1]
- `keys("cart:*")` walks the keyspace on the single thread: Redis freezes for seconds. Use `scan()` with `count(500)`.
- `entries()` is `HGETALL`: slow for big carts. If you only need the update time, `HGET` one field; better, use a sliding TTL (extended on every change) so Redis cleans up itself and no job is needed.
- `delete` is a synchronous `DEL`: switch to `unlink`.
- The job runs on the hour on every service instance: it needs a distributed lock or a single runner.
- Proof: load 1 million test keys, run the job, check `SLOWLOG GET` and `LATENCY LATEST`.
::::

### Exercise 2: Read an on-the-hour latency incident

p99 is normally 1 ms but jumps to 80 ms for a few seconds every hour on the hour. `INFO stats` at 10:00:02 shows `expired_keys` up 900,000 versus a minute earlier; `SLOWLOG GET` is empty. What's the likeliest cause, what do you do in the next 15 minutes, and which hypotheses must you rule out?

::::deep[Solution to Exercise 2]
- **Likeliest:** an hourly cache-loading job sets a round 1-hour TTL, so 900,000 keys expire together; the slowlog is empty because expiry isn't a client command. **15 minutes:** `CONFIG SET lazyfree-lazy-expire yes`; fix the root with TTL jitter.
- **Rule out:** scheduled RDB snapshots (`fork()` blocks the main thread): check `latest_fork_usec`. AOF rewrite and `fsync` stalled on disk: look for "Asynchronous AOF fsync is taking too long". O(N) commands from cron: ruled out by the empty slowlog.
::::

## Summary

- One command thread: fast because commands are O(1), slow for everyone when one is O(N).
- Use `SCAN` instead of `KEYS`, `UNLINK` instead of `DEL` for large values.
- Compact encodings only hold below thresholds; above them memory jumps.
- Jitter TTLs so keys don't expire en masse.
- Separate caches from data that mustn't be lost, with different eviction policies.

Next: [Part 2: Persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster).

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
- "Valkey is a BSD-licensed fork of Redis 7.2; Redis 8 itself is available under AGPLv3 again."
