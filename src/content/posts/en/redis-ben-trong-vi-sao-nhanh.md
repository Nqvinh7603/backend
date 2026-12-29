---
title: "Redis internals: why it is fast, how it stores data and how it removes expired keys"
description: "One KEYS command at 2 a.m. froze Redis for 2.1 seconds and timed out 1,200 requests, with CPU under 15%. This post explains why Redis is fast on a single thread, how it lays data out in RAM, when expired keys are really removed, and which commands to stay away from."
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
Redis runs every command one after another on a single thread. It is fast because the data is already in RAM and most commands are tiny, so one long command such as `KEYS *` makes every client wait. Walk keys with `SCAN`, delete large values with `UNLINK`, and don't let huge numbers of keys expire at the same moment.
:::

::::sheet
### Redis and how it differs from Memcached
Redis is an in-memory key-value store. Values have types (string, list, hash, set, sorted set, stream; since Redis 8 also JSON, time series, vector sets) and commands run on the server. Memcached stores only byte strings.

| | Redis | Memcached |
| --- | --- | --- |
| Command execution | One thread | Multi-threaded |
| Data types | Many types | Byte strings only |
| Persistence, replicas | RDB, AOF, Sentinel, Cluster | Not built in |

### Why Redis is fast
The data is already in RAM. A `GET` costs a few hundred ns of CPU and a network round trip 100–500 µs, so one **event loop** can serve every socket.

```mermaid
flowchart TD
  C["Tens of thousands of clients"] --> E["epoll_wait: which sockets are ready"]
  E --> R["Read, parse command"]
  R --> X["Run on keyspace, one thread"]
  X --> W["Write reply to socket"]
  W --> S["serverCron 10 times/second"]
  S --> E
```

### What single-threaded means in Redis
Redis runs every command on one thread, even in Redis 8, so each command is atomic without locks. In return, one slow command makes every client wait.

- **io-threads** only read and write sockets and are off by default; Redis 8 rewrote them.
- RDB snapshots and AOF rewrites run in a child process from `fork()`.
- `KEYS *` and `HGETALL` on a large hash block everything; use `SCAN` and `HSCAN`.
- To use more cores, run several instances or Redis Cluster.

### Small hashes use listpack, large ones use hashtable
Small collections use a **listpack**, one contiguous byte array. Past the threshold they become a hashtable for good.

```text
Redis 7.4: 512 fields listpack 5,168 B -> 513 fields hashtable 28,816 B (5.6×)
Redis 8.x: 512 fields listpack 5,958 B -> 513 fields hashtable 23,445 B (3.9×)
Threshold: ≤ 512 fields AND each value ≤ 64 B
Large sorted set: dict + skiplist, O(log N)
```

### Expired keys and maxmemory-policy
Redis removes an expired key when a command touches it, or in a sampling loop 10 times per second. At `maxmemory`, **`maxmemory-policy`** decides.

| Instance role | Policy |
| --- | --- |
| Pure cache | `allkeys-lru` or `allkeys-lfu` |
| Sessions, locks, queues | `noeviction`, on a separate instance |
| Cache mixed with sessions | Avoid; if you must, `volatile-lru` |

### Remember
- Redis usually hits network or RAM limits before CPU.
- `INCR` is atomic because only one thread runs commands.
- Add jitter to TTLs so keys don't expire together.
- Group small values into hashes of at most 512 fields to save RAM.
### Interview points
- Why is one thread still fast? → Data is in RAM, there are no locks, and epoll serves many sockets.
- Is Redis 6 and later still single-threaded? → Commands still use one thread; io-threads only handle sockets.
- What happens when memory is full? → The default is `noeviction`: Redis rejects writes but still serves reads.
### Common mistakes
- Running `KEYS *` in production and blocking Redis for seconds.
- Letting one value over 64 bytes turn the whole hash into a hashtable.
- Giving many keys the same TTL, so they expire together and cause a cache avalanche.
::::

Your Redis holds 8 million keys and `GET` has a p99 of 0.4 ms. At two in the morning a session cleanup job calls `KEYS session:*`. Redis goes silent for 2.1 seconds and 1,200 requests time out. The dashboards show CPU under 15%, and the Redis log has no errors.

Average CPU is misleading here. The machine has many cores but Redis runs commands on only one of them, and that core was busy for two full seconds with one command.

## Redis runs every command on one thread

Every command from every client goes through one thread, one at a time. That sounds slow, but a `GET` costs a few hundred nanoseconds of CPU while a network round trip takes 100 to 500 microseconds. Most of the time is spent on the wire. Redis uses `epoll`, so the operating system tells it which sockets have data, and one thread can look after tens of thousands of connections without waiting on any of them.

Running one at a time also has a benefit: no command is ever interrupted by another. Two requests that `INCR` the same key always get two different numbers, with no lock.

The price is that when a command has to walk through many elements, every command behind it waits. `KEYS` looks at all 8 million keys. `HGETALL` on a giant hash, `SMEMBERS` on a large set and `LRANGE 0 -1` have the same effect. Turning on io-threads doesn't help, because those threads only read and write sockets. Redis 8 rewrote that part to be faster, and commands still run on one thread. So do they in Valkey, the BSD fork of Redis 7.2.4 that many cloud services now run.

## Using SCAN and UNLINK instead of KEYS and DEL

`SCAN` does the same job as `KEYS` in many short turns, and Redis serves other clients between turns. `UNLINK` detaches the key right away and lets a background thread free the memory, so removing a large value doesn't make other commands wait the way `DEL` does.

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

`redis` here is a `StringRedisTemplate`. The job as a whole will take longer than before, and that is fine. Two things to know about `SCAN`: it may return the same key twice, and it may miss keys added while it runs. For cleaning up neither matters. For an exact count, use something else.

To stop anyone typing `KEYS` in production by accident, block the dangerous group with the ACL rule `-@dangerous` on the application's account.

## How Redis removes expired keys and why TTLs need jitter

The last lines of the code in the previous section add a random amount (jitter) to the TTL. The reason is how Redis cleans up. When a command touches a key that is past its time, Redis deletes it. Keys nobody reads wait for a loop that runs 10 times a second and samples a few keys with a TTL each time.

That loop runs on the same thread as the commands. A million keys loaded together with the same TTL expire together, the loop has far more to do, and latency jumps. `SLOWLOG` shows nothing, since this isn't a client command. To see it, set `latency-monitor-threshold` and call `LATENCY DOCTOR`.

## A hash over 512 fields changes from listpack to hashtable

Redis stores a small hash as one continuous run of bytes called a listpack, with almost no overhead. Once the hash has more than 512 fields, or one value longer than 64 bytes, it becomes a real hash table and never goes back. Measured on Redis 7.4, a hash of 512 short fields takes 5 KB, and one more field makes it 28 KB.

So with millions of small values of one kind, group them into hashes under 512 fields instead of giving each its own key. If every value needs its own expiry, separate keys are simpler, or use `HEXPIRE`, available since Redis 7.4.

## Choosing a maxmemory-policy for when Redis runs out of RAM

By default, Redis refuses writes once it reaches `maxmemory`. On an instance that is only a cache I set `allkeys-lru` or `allkeys-lfu` so it drops rarely used keys by itself; a lost key is just another read from the database. Sessions, locks and queues stay on `noeviction`, on a different instance. Put them next to the cache and one large cache load can push your customers' sessions out.

## Exercises

### Exercise 1: Review a job that deletes abandoned carts in Redis

Production has 3 million carts, one hash each. A colleague sends you this for review. Find what will cause trouble and fix it.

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
`keys("cart:*")` walks the whole keyspace and Redis freezes for seconds. Use `scan()` with `count(500)`.

`entries()` is `HGETALL`, which pulls the whole cart just to look at the last update time. Reading one field with `HGET` is enough. Better still, give the cart a TTL and extend it whenever the customer changes something; then Redis cleans up by itself and the job can go.

`delete` is `DEL`, so switch to `unlink`. The job also fires on the hour on every instance of the service, so pick one instance to run it or use a distributed lock.

To prove it, load 1 million test keys, run the job, then look at `SLOWLOG GET` and `LATENCY LATEST`.
::::

### Exercise 2: Redis latency rises at the top of every hour

p99 is normally 1 ms but jumps to 80 ms for a few seconds at the top of every hour. At 10:00:02 `INFO stats` shows `expired_keys` up by 900,000 from a minute earlier, and `SLOWLOG GET` is empty. What is the most likely cause, what do you do in the next 15 minutes, and what do you need to rule out?

::::deep[Solution to Exercise 2]
Most likely an hourly job loads the cache with a TTL of exactly 1 hour, so 900,000 keys expire together. The empty slowlog fits, because removing expired keys isn't a client command.

In the next 15 minutes, run `CONFIG SET lazyfree-lazy-expire yes` so the memory is freed on a background thread. The real fix is adding a random amount to the TTL.

Two theories to rule out. For scheduled RDB snapshots, check `latest_fork_usec`, since `fork()` blocks the main thread. For AOF writes stuck on disk, search the log for "Asynchronous AOF fsync is taking too long". An O(N) command from some cron job is already ruled out by the empty slowlog.
::::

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
