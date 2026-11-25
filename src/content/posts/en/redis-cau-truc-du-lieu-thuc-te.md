---
title: "Redis: choosing data structures for real problems"
description: "A hash or a JSON string for an object, a shopping cart as a hash, a queue as a list or a stream, sets for likes and mutual friends, sorted sets for leaderboards, and a case study of a ZSET delay queue that auto-cancels ride requests: why read-then-delete processed 784 duplicates out of 2,000 rides."
date: 2026-11-18
area: database
level: mid
kind: practice
series: backend-advanced
tags: [redis-data-structures, redis-hash, sorted-set, delay-queue, redis-streams, leaderboard]
---

> **Redis** series: [1. Redis internals: why it is fast](/en/posts/redis-ben-trong-vi-sao-nhanh) · [2. Persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster) · **3. Choosing data structures for real problems**

Most Redis code in Java projects only ever calls `opsForValue().set(key, json)`, throwing away the main reason to choose Redis: data structures whose commands run atomically on the server. This post covers when to use each type, where its limits are, and how to design a delay queue that auto-cancels ride requests (commands tried on Redis 7.4). Encodings and O(N) commands are in [part 1](/en/posts/redis-ben-trong-vi-sao-nhanh); hash tags and Cluster are in [part 2](/en/posts/redis-persistence-replication-cluster).

:::summary
- The right structure = one round-trip instead of five, and no race condition.
- Hash: read/update one field with one atomic command. JSON string: when you always read/write the whole object.
- A list as a queue has no acks: crash after `BRPOP` and the message is gone. Need acks? Use a Stream.
- Set: likes, deduplication, mutual friends (`SINTER` on big sets blocks all of Redis). Sorted set: leaderboards, delay queues.
- Trap #1: reading and then writing/deleting in two separate commands. Measured: 784 duplicates out of 2,000 rides.
- Trade-off: Redis is fast but can lose data; the database stays the source of truth.

**Picture it:** Redis is a toolbox and each data type is a tool. Stuffing everything into a JSON string is using only the hammer.
:::

**At a glance:**

```mermaid
flowchart TD
  A{"What is the problem?"} -->|"Cache, counter, lock"| B["String"]
  A -->|"Edit single fields"| C["Hash"]
  A -->|"Queue without ack"| D["List"]
  A -->|"Need ack"| E["Stream"]
  A -->|"Likes, dedup"| F["Set"]
  A -->|"Ranking, delayed queue"| G["Sorted set"]
  G --> H["Atomic claim"]
  H --> I["DB stays source of truth"]
```

::::sheet
### A hash or a JSON string
The right structure means one round trip instead of five, and no races. Reading or changing **single fields**: use a **hash**; always the whole object: a JSON string.

| Need | JSON string | Hash |
| --- | --- | --- |
| Read username | `GET` the whole string | `HGET` one field |
| Update age | read-modify-write, racy | `HSET`, atomic |
| Get everything | `GET`, one command | `HGETALL` |

### String, List and Stream
**Strings** for caches, counters, locks. A **List** is a queue without acks: crash after `BRPOP` and the job is gone. Need acks and several consumer groups: use a **Stream**.

```bash
INCR rl:u1:202611181030   # rate-limit counter
LPUSH queue job1          # List: no ack
XADD orders * id o1       # Stream
XREADGROUP GROUP billing c1 STREAMS orders >
XACK orders billing <id>  # ack only when done
```

### Hash, Set and Sorted set
Each type is a tool for one kind of problem. Set operations on big sets block all of Redis.

- **Hash**: shopping carts, `HINCRBY cart:{u1} p100 2`
- **Set**: likes, dedup; `SINTER` on big sets blocks the main thread
- **Sorted set**: leaderboards, top N, delay queues
- On equal scores, a ZSET orders by member name

### Auto-cancelling a ride after 10 minutes
A ZSET with `orderId` as member and the expiry time as score. Workers must **claim atomically**: reading then removing in two commands double-cancelled 784 of 2,000 rides.

```mermaid
flowchart TD
  A["ZADD: score = now + 10 min"] --> B["Worker: Lua ZRANGE + ZREM"]
  B --> C["UPDATE ... WHERE status = 'WAITING'"]
  C -->|1 row| D["Notify via outbox"]
  C -->|0 rows| E["Driver accepted, skip"]
  F["DB scan every 5 min"] -.->|safety net| C
```

### Good habits
Few round trips, no long work on the server, and every key with a controlled size and TTL.

| Habit | How |
| --- | --- |
| Fewer round trips | `MGET`, pipelining |
| Avoid big keys | `--bigkeys`, delete with `UNLINK` |
| Spread cache TTLs | add jitter |
| O(N) commands | no `KEYS` in production |

### Remember
- `INCR` then a separate `EXPIRE`: the key may live forever.
- Pipelines aren't atomic; use `MULTI/EXEC` or Lua.
- Redis is fast but can lose data.
- The database stays the source of truth.
### Interview points
- Hash or JSON string? → Per-field updates: hash; whole object: JSON.
- What does a List queue lack? → Acks and multiple consumer groups.
- Workers double-processing a ZSET? → Claim atomically with Lua, or `ZREM` returning 1.
### Common mistakes
- Caching JSON then editing one field read-modify-write, losing updates.
- `SINTER` on two million-member sets while every `GET` waits.
- Letting Redis be the only place that knows which rides to cancel.
::::

## 1. The opening question: a hash or a JSON string?

**Key idea:** if you often update individual fields, use a hash (each update is one atomic command); if you always read/write the whole object, use a JSON string.

```bash
# Option A: a JSON string
SET user:1 '{"uid":1,"username":"vinh","email":"vinh@example.com","age":33}'

# Option B: a hash
HSET user:1 uid 1 username vinh email vinh@example.com age 33
```

| Need | JSON string | Hash |
| --- | --- | --- |
| C1 read `username` | `GET` the whole string, parse it in the app | `HGET user:1 username` |
| C2 update `age` | `GET`, modify, `SET`: 2 round-trips and a **race** | `HSET user:1 age 34`: atomic |
| C3 fetch everything | `GET`: one command | `HGETALL` |
| Memory (measured) | 136 bytes | 112 bytes (listpack) |

:::tradeoff[Storing an object as a hash or as a JSON string]{level=mid}
- **Hash**: read/update **individual fields**, several writers changing different fields, counters on a field (`HINCRBY`). Only one level, no nested objects.
- **JSON string**: always read/write **the whole object**, deeply nested objects, a cached copy of a serialized response.
:::

:::pitfall[Caching an object as JSON and then updating one field with read-modify-write loses updates]{level=mid}
`GET` → parse → change `age` → `SET`: two instances changing `age` and `email` overwrite each other. For a cache, **delete the key** after writing to the database ([cache-aside](/en/posts/cache-aside-va-invalidation)); for a primary store, use a per-field `HSET`.
:::

::::deep[The user object's three needs, RedisJSON, and when to pick JSON]
- The object `{uid, username, email, age}` has three needs: C1 reads only `username` (shown in the header, called very often), C2 updates only `age`, C3 fetches the whole object.
- A hash sends only a few bytes for C1; for C3, JSON deserializes straight into an object, while a hash must map the fields onto an object. With a hash, each `HSET` only touches its own field.
- C2 matters most: between JSON's two round-trips another request can cut in, and the later write wipes out the other one's change. A round-trip is one send-and-receive over the network. Atomic means it runs as a whole and nobody can cut in halfway.
- Small hashes are also more compact thanks to listpack; hash values are strings.
- JSON string: a single `SET ... EX` writes and sets the TTL atomically.
- **RedisJSON** (a module, included in Redis Stack and Redis 8): stores structured JSON, `JSON.SET user:1 $.age 34` updates one path, `JSON.GET user:1 $.username` reads one. The best of both, at the cost of depending on a module.
- For the three needs above, pick a hash; if C3 made up 99% of calls and the object were nested, pick JSON.
- The lost update only shows up under load. For a cache, delete the key so the next read reloads it instead of updating it; `WATCH/MULTI/EXEC` or a Lua script makes the read-modify-write run atomically on the server.
::::

## 2. String

**Key idea:** caches, counters, sessions, locks; the common trap is `INCR` then `EXPIRE` as two separate commands.

| Used for | How |
| --- | --- |
| Caching objects, responses | Already serialized (JSON, protobuf, compressed) |
| Counters | Atomic `INCR`, `INCRBY`, `INCRBYFLOAT` |
| Shared sessions | Across several instances |
| Distributed locks | `SET key token NX PX ttl`: read [the lock review post](/en/posts/redis-distributed-lock-review) first |

A fixed-window rate limiter, 100 requests per minute per user:

```bash
INCR rl:u1:202611181030       # returns 1 on the first request of the minute
EXPIRE rl:u1:202611181030 60  # the app only calls this when INCR returned 1
```

:::pitfall[`INCR` followed by a separate `EXPIRE` can create a key that never expires]{level=mid}
If the app dies between the two, the counter lives forever: the user is blocked permanently once they hit 100. Combine them with `MULTI/EXEC`, a Lua script, or since Redis 7 `EXPIRE key ttl NX` in the same transaction.
:::

::::deep[SDS, size limits and three atomic options]
- Strings are implemented with SDS, Redis's own string type: binary safe, O(1) length, no overflow on append (see part 1). The limit is 512 MB, but keep values under 10 KB.
- Counters serve view counts, API call counts, generating increasing IDs. Spring Session uses a hash, but the idea is the same. Locks have many traps; don't write your own before reading the review post.
- `INCR`/`EXPIRE` split: the app dies **or loses its connection** between the two; with per-day keys, memory slowly leaks. Three atomic options:
  - Send both inside one `MULTI/EXEC` (or a transactional pipeline).
  - A Lua script: `local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return c`.
  - Since Redis 7: `EXPIRE key ttl NX` (set only if there is no TTL yet); sending it in the same transaction is enough.
::::

## 3. List

**Key idea:** lists fit recent-items lists and simple queues; with no ack and no multiple consumer groups, use a Stream when you need those.

Both ends are O(1) (`LPUSH`, `RPUSH`, `LPOP`, `RPOP`), range reads use `LRANGE`. `BRPOP` removes the element before processing: a consumer that dies loses the message.

A **Stream** (Redis 5) is an append-only log with increasing IDs, adding consumer groups, a pending entries list (messages not yet `XACK`-ed) and **`XAUTOCLAIM`** to take over abandoned messages.

```bash
XADD orders * id o1 amount 250000          # producer
XGROUP CREATE orders billing 0             # the "billing" group
XREADGROUP GROUP billing c1 COUNT 10 BLOCK 5000 STREAMS orders >
XACK orders billing 1794975683643-0        # ack only after processing
XPENDING orders billing                    # delivered but not yet acked
```

:::tradeoff[A list, a Stream or a real message broker]{level=mid}
| Pick | When |
| --- | --- |
| List | A simple queue, one consumer group, losing a few jobs on a crash is fine |
| Stream | You need acks, several consumer groups, moderate volume, Redis already running |
| Kafka, RabbitMQ | High volume, long retention on disk, nothing may be lost ([choosing a message broker](/en/posts/message-broker-va-cach-chon)) |
:::

::::deep[A list as a queue: four limits, the reliable-queue fix, and Stream's limits]
A list keeps elements in insertion order; underneath it is a quicklist (a linked list of listpacks). Recent-items lists: the 10 newest posts with `LPUSH` + `LTRIM 0 9`; simple timelines. Queues: the producer does `LPUSH`, the consumer does `BRPOP` (blocking until an element arrives).

The limits, stated more precisely:

- **At most 2³² − 1 elements**: rarely a real problem; a list that big became a big key long before.
- **No multiple consumer groups**: a popped element is gone and only one consumer receives it. If two services (sending email, updating statistics) both need the same event, you have to push it into two lists yourself.
- **No ack** (confirmation that processing finished): if a consumer dies right after `BRPOP`, the message is lost.
- **Weak ordering with several consumers**: the list keeps its order, but with three parallel consumers the order in which they **finish** is no longer guaranteed.

:::pitfall[Crashing right after `BRPOP` loses the message forever]{level=mid}
`BRPOP` removes the element from the list before the app processes it. If the instance is killed, redeployed or runs out of memory in between, the job vanishes and nobody knows.

The classic fix is a **reliable queue**: `BLMOVE queue processing RIGHT LEFT` atomically moves the element into a `processing` list, and you only `LREM processing 1 <job>` after processing succeeds. A cleanup job pushes back elements that have sat in `processing` too long. But that is reimplementing half a message broker; since Redis 5, use a **Stream** instead.
:::

Stream: each consumer group receives every message, and consumers within a group share them; recent history can be replayed. Limits: the data lives in RAM (you must `XTRIM`/`MAXLEN`), and durability is only as good as Redis's persistence and asynchronous replication. A list is the lightest option (for example resending a marketing email). Kafka and RabbitMQ fit when acknowledged messages must never be lost and you need an ecosystem (connectors, schema registry).
::::

## 4. Hash

**Key idea:** a field → value map, every field operation atomic: a good fit for a shopping cart `cart:{userId}`.

| Operation | Command |
| --- | --- |
| Add a product | `HSET cart:{u1} p100 1` |
| Increase the quantity | `HINCRBY cart:{u1} p100 2` (returns 3) |
| Number of lines in the cart | `HLEN cart:{u1}` |
| Remove a product | `HDEL cart:{u1} p200` |
| Quantity of one product | `HGET cart:{u1} p100` |
| The whole cart | `HGETALL cart:{u1}` |

It stays correct even if the user clicks "add" in two tabs at the same time, with no lock needed.

::::deep[Other uses of hashes, and a cart in a real implementation: TTL, prices, negative quantities, hash tags]
- The encoding (how Redis stores it underneath) is listpack when small and hashtable when large.
- Uses: objects read or updated per field (section 1); grouped counters `HINCRBY stats:2026-11-18 api_calls 1`; carts with product IDs as fields and quantities as values.
- **Set a TTL on the whole cart** (`EXPIRE cart:{u1} 2592000`, 30 days) and extend it on every change, so abandoned carts clean themselves up.
- **Don't store prices in the cart**. Read prices from the catalogue when displaying and recompute them at checkout, otherwise users keep an old price forever.
- `HINCRBY` with a negative number can bring the quantity to 0 or below. You need a Lua script "decrement, and delete the field if ≤ 0" to keep the invariant.
- The `{u1}` hash tag means other keys for the same user (`checkout:{u1}`) land in the same slot, if you later need to operate on them together in Cluster.
::::

## 5. Set

**Key idea:** unordered unique members: likes, deduplication, set operations; large sets block the main thread.

| Problem | Command |
| --- | --- |
| Deduplication | `SADD` returns 1 if new, 0 if already there |
| Likes | `SADD likes:post:9 u1`, `SISMEMBER`, `SCARD` |
| Mutual friends | `SINTER followers:a followers:b`; count only: `SINTERCARD 2 f:a f:b LIMIT 100` (7.0) |
| Lucky draws | `SRANDMEMBER`, `SPOP` |

:::pitfall[`SINTER` on two follower sets with a million members blocks Redis for everyone]{level=mid}
Two sets with a million members each mean hundreds of ms of blocking the main thread. Only count (`SINTERCARD ... LIMIT`), cap the input, or precompute and cache.
:::

::::deep[Encodings, complexity, and avoiding a blocking SINTER]
- The encoding is `intset` when it holds only small integers, `listpack` when small, and `hashtable` when large.
- Deduplication: counting unique users who viewed a post today, marking messages as processed. Suggestions with `SDIFF`, merging with `SUNION`.
- Limits: at most 2³² − 1 members. `SINTER` is O(N × M) in the worst case (N: size of the smallest set, M: number of sets); `SUNION`/`SDIFF` are O(total number of members).
- Computing "mutual friends" for a celebrity account with `SINTER` runs on the single command thread, and the result (possibly hundreds of thousands of members) still has to go over the network.
- Cap the input: only the 1,000 most recent followers. A replica dedicated to analytics.
- For estimates (counting millions of unique users): HyperLogLog, 12 KB for any size, 0.81% error.
::::

## 6. Sorted set (ZSET)

**Key idea:** each member has a score and the set is always ordered by score, so the top N or "everything due before now" is cheap.

```bash
ZINCRBY lb:2026-11 50 alice          # add points
ZREVRANGE lb:2026-11 0 9 WITHSCORES  # top 10
ZREVRANK lb:2026-11 alice            # my rank (0-based)
ZSCORE lb:2026-11 alice
```

Equal scores are ordered lexicographically by member, not by who got there first. To tie-break by time, pack a timestamp into the score and keep it below 2⁵³.

::::deep[What's underneath, uses, tie-breaking equal scores and the 2⁵³ double limit]
- The score is a 64-bit floating point number. Underneath it is a skiplist + dict (a listpack when small); a skiplist is a multi-level linked list that gives O(log N) search. Reading by rank range or score range is O(log N + M).
- Uses: leaderboards, top N, priority queues; **delay queues** (the score is the due time, section 8); sliding-window rate limiters (the score is each request's timestamp, `ZREMRANGEBYSCORE` drops old requests, `ZCARD` counts); secondary indexes by time.
- A tie-break is the rule that decides between equals.

I tried it with `alice 1500, bob 1500, carol 1800`: `ZREVRANGE` returned `carol, bob, alice`; bob's `ZREVRANK` was 1 and alice's was 2. Two players with the same score are ordered by **reverse** lexicographic order of their names.

:::pitfall[On equal scores a ZSET orders by name, and packing a timestamp into the score can exceed double precision]{level=mid}
If you want "on equal points, whoever got there first ranks higher", you have to encode both into the score, for example `score = points × 10^10 + (9_999_999_999 − epochSecond)`.

But the score is a `double`, which only represents integers exactly up to 2⁵³ ≈ 9 × 10¹⁵. This formula is only correct while points stay below roughly 900,000; beyond that, two different players can be rounded to the same score.

What to do: work out the points limit up front, use a coarser time unit, or keep the tie-break in the app (fetch a few extra members around the boundary and re-sort them by a timestamp stored in a hash).
:::
::::

## 7. Less common types worth knowing

**Key idea:** beyond the five main types (and Stream in section 3), knowing the name and the problem is enough.

| Type | Used for |
| --- | --- |
| Bitmap | Flags per contiguous numeric ID, check-ins |
| HyperLogLog | Approximate unique counts, 12 KB |
| Geo | Radius search |
| Bitfield | Many small counters in one string |

::::deep[Example commands for each type]
| Type | Used for | Example |
| --- | --- | --- |
| Bitmap | flags per contiguous numeric ID, daily check-ins | `SETBIT login:2026-11-18 34 1`, `BITCOUNT` |
| HyperLogLog | approximate unique counts, 12 KB | `PFADD uv:home u1`, `PFCOUNT uv:home` |
| Geo | radius search | `GEOADD`, `GEOSEARCH ... BYRADIUS 2 km` |
| Stream | log/queue with consumer groups and acks | section 3 |
| Bitfield | many small counters inside one string | `BITFIELD` |
::::

## 8. Case study: auto-cancel a ride after 10 minutes

**Key idea:** a ZSET with `orderId` as member and the expiry time as score; workers must claim atomically, and the cancel in the database must be conditional.

### 8.1. The problem

No driver within 10 minutes means auto-cancel; a few thousand rides per minute, several instances, **never cancel twice**, **never miss** one.

### 8.2. The options

Pick a ZSET: fast and shared between instances; if the load allows it, a database scan is simpler and worth considering first.

::::deep[Detailed constraints, comparing 5 ways to build a delay queue, and the final choice]
A customer requests a ride; if no driver accepts it within 10 minutes, the system cancels it automatically and says "no drivers are available right now". Cancelling a few seconds late is acceptable. Cancelling twice means two notifications, two refunds. The price of a ZSET is handling atomic claiming (taking ownership), crashes and idempotency (running many times has the same effect as running once) yourself.

| Approach | Pros | Cons |
| --- | --- | --- |
| Scan the database every second `WHERE status = 'WAITING' AND created_at < now() - 10 minutes` | Simple, a single source of truth | Constant database load, needs an index, several instances scanning at once need locking (`SKIP LOCKED`) |
| A Redis key with a 10-minute TTL + a keyspace notification on expiry | No scanning | Notifications are pub/sub with **no guarantee**: a disconnected subscriber loses events; key expiry can be late |
| `@Scheduled`/in-memory timers in each instance | No infrastructure needed | Everything is lost on restart, no work sharing between instances |
| A message broker with delays (RabbitMQ delayed exchange, SQS delays of up to 15 minutes) | The textbook fit, with acks | More infrastructure; Kafka has no built-in delay |
| **ZSET**: the member is the `orderId`, the score is the expiry time | Fast, shared between instances, O(log N) retrieval by time | You have to handle atomic claiming, crashes and idempotency yourself |

:::tradeoff[Delay queue: a Redis ZSET, a database scan or a broker with delays]{level=senior}
- **Database scan** (`SELECT ... FOR UPDATE SKIP LOCKED` on an `(status, expires_at)` index): one source of truth, nothing lost, enough for a few thousand jobs per minute. Choose this first if the load allows it.
- **ZSET**: low latency, light on the database, work naturally shared between instances. You need atomic claiming, a visibility timeout, an idempotent handler, and an infrequent database scan as a safety net because Redis can lose data.
- **A broker with delays** (RabbitMQ delayed messages, SQS, Pulsar): acks and retries built in; more infrastructure, and cancelling an already scheduled message is often hard (so the handler still has to check the state).
- For the ride-hailing problem, I'd choose a ZSET + `UPDATE ... WHERE status = 'WAITING'` + a database scan every 5 minutes as the safety net.
:::
::::

### 8.3. A ZSET-based design

```bash
ZADD order:pending-timeout 1794976290000 order-o1   # score = now + 10 minutes (ms)
ZREM order:pending-timeout order-o1                 # a driver accepted: remove from the queue
```

The worker fetches rides with score ≤ now and cancels them. The first version everyone thinks of:

```java
List<String> due = redis.zrangeByScore(KEY, "-inf", now, 0, 50); // 1. read the due rides
redis.zrem(KEY, due.toArray(String[]::new));                     // 2. delete them
due.forEach(this::cancelOrder);                                  // 3. cancel them
```

Four workers that all read before anyone deletes get the same list. Measured with 2,000 rides expiring over 1 second, 4 workers, Jedis 5.2 on Redis 7.4:

```text
naive  processed=2000 distinct, duplicates=784, left=0
atomic processed=2000 distinct, duplicates=0, left=0
```

**784 rides were cancelled more than once.** The `atomic` version combines the read and the delete into one Lua script:

```java
static final String CLAIM = """
    local due = redis.call('ZRANGE', KEYS[1], '-inf', ARGV[1], 'BYSCORE', 'LIMIT', 0, ARGV[2])
    if #due > 0 then redis.call('ZREM', KEYS[1], unpack(due)) end
    return due
    """;

@SuppressWarnings("unchecked")
List<String> claimDue(long nowMs, int batch) {
    return (List<String>) redis.eval(CLAIM, List.of(KEY), List.of(String.valueOf(nowMs), String.valueOf(batch)));
}
```

:::pitfall[Reading and then deleting from a ZSET in two separate commands makes several workers process the same items]{level=mid}
Claim atomically with Lua, or only process the elements for which your own `ZREM` returned 1.
:::

::::deep[Two ways to claim without Lua]
- After `ZRANGEBYSCORE`, call `ZREM` for **each** member and only process the members for which `ZREM` returned 1 (whoever manages to delete it owns it). Correct, but one round-trip per ride.
- `ZPOPMIN` is also atomic, but it takes elements that aren't due yet unless you check the score.
- `ZRANGEBYSCORE` followed by a `ZREM` whose result you don't check is check-then-act: checking, then acting, in two separate steps. A test with 4 workers and 2,000 elements produced 784 elements processed more than once.
::::

### 8.4. What can still go wrong

| Hole | Fix |
| --- | --- |
| 1. Crash after claiming: the ride stays `WAITING` forever | Visibility timeout: move to a `processing` ZSET (score = now + 60 seconds); or scan the database every 5 minutes for rides `WAITING` longer than 11 minutes |
| 2. A driver accepts just as the worker cancels | The database is the source of truth: `UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'`; zero rows means skip |

::::deep[The two holes in detail, and four more failure points: duplicate notifications, clock skew, losing Redis data, a giant ZSET]
An atomic claim only stops duplicate processing. For hole 1, the element has already left the ZSET; the claim moves it into `processing` instead of deleting it, only `ZREM processing` once done, and a job pushes back overdue elements. For hole 2, the accepting thread's `ZREM` races with the worker's claim; zero affected rows means the driver accepted first. The accept statement has the opposite condition, so the handler is **idempotent** even if it runs twice.

3. **Notifications sent twice**: send only after the `UPDATE` succeeds (1 affected row), ideally through an outbox so it isn't lost if you crash halfway.
4. **Clock skew between instances**: workers compare scores with their own machine's clock. A skew of a few hundred ms only makes cancellations slightly early or late; for large skews, use Redis's `TIME` as the shared reference.
5. **Losing Redis data** (an asynchronous failover, an accidental flush): the database safety-net scan from point 1 covers this case too. This is why Redis shouldn't be the only place that knows "which rides need cancelling".
6. **One giant ZSET on Cluster** is one key on one node. With millions of elements, split it into bucketed keys (`order:pending-timeout:{0..15}` by a hash of the orderId) and have each worker scan the buckets.

When timers are reset constantly (a million devices sending heartbeats, ~333K resets per second), each reset is a round trip to Redis.
::::

## 9. Good habits when using Redis

**Key idea:** few round-trips, no long jobs on the server, and every key with a controlled size and TTL.

| Habit | How |
| --- | --- |
| Cut round-trips | `MGET`/`MSET`, `HMGET`, **pipelining**: 100 sequential `GET`s with a 0.5 ms RTT take 50 ms, one pipeline about 1 ms |
| No long jobs | Big Lua loops, O(N) commands ([part 1](/en/posts/redis-ben-trong-vi-sao-nhanh)) |
| Cache TTLs | Short, spread with jitter ([cache failures](/en/posts/su-co-cache-avalanche-breakdown-penetration)) |
| Avoid big keys | Strings > 10 KB, collections > 5,000 members; delete with `UNLINK` |
| Know a node's ceiling | ~50K SET/s, 80K GET/s without pipelining; ≤ 32 GB per instance |

::::deep[Habit details and a complexity table for common commands]
- O(N) commands on large collections: see section 5.
- Pipelining means sending many commands without waiting for each reply. A pipeline isn't atomic; if you need atomicity, use `MULTI/EXEC` or Lua.
- Find big keys with `redis-cli --bigkeys`, `--memkeys`, `MEMORY USAGE`; delete them with `UNLINK` instead of `DEL` ([the big key section](/en/posts/su-co-cache-avalanche-breakdown-penetration)).
- The node-ceiling numbers and a 1-million-QPS counter case study are in [Caching in system design: cache tiers and large-scale counters](/en/posts/cache-nhieu-tang-va-bo-dem-quy-mo-lon).
- **Choose the right structure** instead of stuffing everything into a JSON string.
- **Hash tags** for groups of keys you need to operate on together in Cluster ([part 2](/en/posts/redis-persistence-replication-cluster)).
- **Know a command's complexity** before using it; the Redis docs state it for every command.
- **Use structured key names**: `service:entity:{id}:field`, just short enough, easy to find and easy to restrict with prefix-based ACLs.

| Command | Complexity | Notes |
| --- | --- | --- |
| `GET`, `SET`, `HGET`, `SADD`, `SISMEMBER` | O(1) | safe |
| `ZADD`, `ZRANK`, `ZREM` | O(log N) | safe |
| `ZRANGE ... LIMIT`, small `LRANGE` | O(log N + M) | safe when M is small |
| `HGETALL`, `SMEMBERS`, `LRANGE 0 -1` | O(N) | only when you know N is small |
| `SINTER`, `SUNION`, `SORT` | O(N·M) or worse | careful on large collections |
| `KEYS`, `FLUSHALL` (synchronous) | O(N of the whole keyspace) | banned in production |
::::

## Exercises

### Exercise 1: a monthly leaderboard with a tie-break

**Task:** a game has a monthly leaderboard. It needs the top 10, the current player's rank, and on equal points whoever reached that score first ranks higher. The maximum score is 100,000. Old monthly boards are kept for 3 months and then deleted.

::::deep[Solution to Exercise 1: a score packing points and timestamp, adding points with Lua]
- Key `lb:{2026-11}`, member `playerId`. Score = `points × 10^10 + (9_999_999_999 − epochSecond when the points were reached)`. With points ≤ 100,000, the maximum score is about 10¹⁵ + 10¹⁰ < 2⁵³, so the double stays exact.
- Adding points can't use `ZINCRBY` (the timestamp part has to change too), so use Lua: read the old score, extract the points (`math.floor(score / 1e10)`), add the new points, attach the current timestamp, `ZADD`. It runs atomically on the server.
- Top 10: `ZREVRANGE lb:{2026-11} 0 9 WITHSCORES`, then the app extracts the points for display. My rank: `ZREVRANK` + 1.
- Cleanup: `EXPIREAT lb:{2026-11}` set to the end of the third month after it. If a month has tens of millions of players, this key is a big key: consider keeping only the top 10,000 with a periodic `ZREMRANGEBYRANK lb 0 -10001` and storing full scores in the database.
::::

### Exercise 2: a distributed lock for two requests booking the same seat

**Task:** two concurrent requests book seat A34_S012C on flight FA634; use a Redis lock so only one request is processed, without implementing the database or the booking logic.

The full solution with runnable Java code is in [the distributed lock review post, exercise 3](/en/posts/redis-distributed-lock-review).

::::deep[Solution to Exercise 2: the key points]
The code uses Jedis, `SET NX PX` + unlocking with a token-comparing Lua script; 200 rounds × 8 requests, with exactly one request booking each time.

- Lock exactly the resource: `lock:seat:FA634:A34_S012C`.
- Use a random token, and compare it on unlock.
- Re-check the seat's state **after** acquiring the lock.
- In a real system, a conditional statement in the database is still the last line of defence.
::::

## Remember

- [ ] Update fields with `HSET`, not read-modify-write on a JSON string.
- [ ] Combine `INCR` and `EXPIRE` into one atomic operation.
- [ ] Know when a List is enough, and when you need a Stream or a real broker.
- [ ] Claim atomically for a ZSET delay queue (784/2,000 otherwise).
- [ ] Close the two holes after a claim: a crash after claiming, a race with the driver.
- [ ] Know which commands are O(N) or worse and why they block every client.

## Useful phrases for interviews

- "Redis is really a data structure server, not just a key-value cache, so I pick the structure that matches the access pattern."
- "A hash lets us update one field in a single atomic round-trip, without a read-modify-write race."
- "Read-modify-write on a JSON blob causes lost updates under concurrency, so for a cache I'd just delete the key."
- "A plain list has no acknowledgements, so if we need at-least-once delivery I'd move to Streams with consumer groups."
- "We keep the leaderboard in a sorted set per month and encode the timestamp into the score as a tie-break."
- "A delay queue on a sorted set uses the due time as the score, and workers claim due items atomically with a Lua script."
- "If a worker dies, the item reappears after the visibility timeout, so the handler has to be idempotent."
- "The database stays the source of truth; the cancel is a conditional update on the status."
- "Pipelining cut the latency of the batch from fifty milliseconds to about one, but it isn't atomic."
- "For approximate cardinality at scale, HyperLogLog costs twelve kilobytes regardless of size."
