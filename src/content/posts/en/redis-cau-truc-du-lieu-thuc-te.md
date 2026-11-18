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

Most Redis code in Java projects only ever calls `opsForValue().set(key, json)`. It works, but it throws away the main reason to choose Redis: data structures whose commands run on the server, atomically, without pulling data into the app and writing it back. Picking the right structure is often the difference between one round-trip and five, and between correct code and a race condition.

This post goes through each type with the question "when do I use it, and where are its limits", then works through a full case study: a delay queue that auto-cancels ride requests. The background on encodings and why O(N) commands are dangerous is in [part 1](/en/posts/redis-ben-trong-vi-sao-nhanh); hash tags and Cluster are in [part 2](/en/posts/redis-persistence-replication-cluster). All commands were tried on Redis 7.4.

## 1. The opening question: a hash or a JSON string?

Take a user object `{uid, username, email, age}` and three needs:

- C1: read only `username` (shown in the header, called very often).
- C2: update only `age`.
- C3: fetch the whole object.

Two ways to store it:

```bash
# Option A: a JSON string
SET user:1 '{"uid":1,"username":"vinh","email":"vinh@example.com","age":33}'

# Option B: a hash
HSET user:1 uid 1 username vinh email vinh@example.com age 33
```

Need by need:

| Need | JSON string | Hash |
| --- | --- | --- |
| C1 read username | `GET` the whole string, parse it in the app | `HGET user:1 username`, only a few bytes on the wire |
| C2 update age | `GET`, parse, modify, `SET` back: 2 round-trips and a **race** | `HSET user:1 age 34`: one atomic command |
| C3 fetch everything | `GET`: one command, deserialize straight into an object | `HGETALL`, map the fields onto an object |
| Memory (measured) | 136 bytes | 112 bytes (listpack) |

C2 matters most. With JSON, two requests updating two different fields (one changes `age`, the other `email`) with read-modify-write overwrite each other: the later write wins and the other request's change disappears. With a hash, each `HSET` only touches its own field.

:::tradeoff[Storing an object as a hash or as a JSON string]{level=mid}
- **Hash**: when you often read or update **individual fields** (C1, C2), when several writers change different fields, when you need counters on a field (`HINCRBY`). Small hashes are also more compact thanks to listpack. Limits: only one level, values are strings, no nested objects.
- **JSON string**: when you always read/write **the whole object** (C3 dominates), the object is deeply nested, or it is a cached copy of an already serialized response. A single `SET ... EX` writes and sets the TTL atomically.
- **RedisJSON** (a module, included in Redis Stack and Redis 8): stores structured JSON, `JSON.SET user:1 $.age 34` updates one path, `JSON.GET user:1 $.username`. The best of both, at the cost of depending on a module.
- For the three needs above, a hash is the better choice; if C3 made up 99% of calls and the object were nested, I'd pick JSON.
:::

:::pitfall[Caching an object as JSON and then updating one field with read-modify-write loses updates]{level=mid}
`GET` → parse → change `age` → `SET` is not atomic. Two instances doing this on two different fields overwrite each other's changes (a lost update), and the bug only shows up under load. If it is a cache, don't update it: **delete the key** after writing to the database so the next read reloads it (see [cache-aside](/en/posts/cache-aside-va-invalidation)). If Redis is the primary store, use a hash with a per-field `HSET`, or `WATCH/MULTI/EXEC`, or a Lua script so the read-modify-write runs atomically on the server.
:::

## 2. String

String is the most basic type, implemented with SDS (binary safe, O(1) length, no overflow on append; see part 1). The limit is 512 MB, but you should keep values under 10 KB.

Uses:

- **Caching objects or responses** that are already serialized (JSON, protobuf, compressed).
- **Counters**: atomic `INCR`, `INCRBY`, `INCRBYFLOAT`. View counts, API call counts, generating increasing IDs.
- **Sessions shared** across several instances (Spring Session uses a hash per session, but the idea is the same).
- **Distributed locks**: `SET key token NX PX ttl`. There are many traps; read [the lock review post](/en/posts/redis-distributed-lock-review) before writing your own.

A fixed-window rate limiter (at most 100 requests per minute per user) is a good example of an atomicity trap:

```bash
INCR rl:u1:202611181030       # returns 1 on the first request of the minute
EXPIRE rl:u1:202611181030 60  # the app only calls this when INCR returned 1
```

:::pitfall[`INCR` followed by a separate `EXPIRE` can create a key that never expires]{level=mid}
If the app dies (or loses its connection) between `INCR` and `EXPIRE`, the counter key lives forever without a TTL; with a per-minute rate limiter the user is blocked permanently once they hit 100, and with per-day keys memory slowly leaks. Make it atomic: send both inside one `MULTI/EXEC` (or a transactional pipeline), or use a Lua script `local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return c`. Since Redis 7 there is also `EXPIRE key ttl NX` (set only if there is no TTL yet); sending it in the same transaction is enough.
:::

## 3. List

A list keeps elements in insertion order, with O(1) push/pop at both ends (`LPUSH`, `RPUSH`, `LPOP`, `RPOP`) and range reads with `LRANGE`. Underneath it is a quicklist (a linked list of listpacks).

Uses: recent-items lists (the 10 newest posts: `LPUSH` + `LTRIM 0 9`), simple timelines, and **queues**: the producer does `LPUSH`, the consumer does `BRPOP` (blocking until an element arrives).

The limits the slides list, stated more precisely:

- **At most 2³² − 1 elements**: rarely a real problem; a list that big became a big key long before.
- **No support for multiple consumer groups**: a popped element is gone and only one consumer receives it. If two services (sending email and updating statistics) both need the same event, you have to push it into two lists yourself.
- **No acknowledgement (ack)**: if a consumer dies right after `BRPOP`, the message is lost.
- **Weak ordering with several consumers**: the list keeps its order, but when three parallel consumers process three consecutive elements, the order in which they **finish** is no longer guaranteed.

:::pitfall[Crashing right after `BRPOP` loses the message forever]{level=mid}
`BRPOP` removes the element from the list before the app processes it. If the instance is killed, redeployed or runs out of memory in between, the job vanishes and nobody knows. The classic fix is a **reliable queue**: `BLMOVE queue processing RIGHT LEFT` atomically moves the element into a `processing` list, you only `LREM processing 1 <job>` after processing succeeds, and a cleanup job pushes back elements that have sat in `processing` for too long. But that is reimplementing half a message broker. Since Redis 5, use a **Stream** instead.
:::

A **Stream** (Redis 5) is the answer to those limits: an append-only log with increasing IDs, **consumer groups** (each group receives every message, and consumers within a group share them), a **pending entries list** that remembers messages delivered but not yet `XACK`-ed, and `XAUTOCLAIM` so another consumer can take over abandoned messages.

```bash
XADD orders * id o1 amount 250000          # producer
XGROUP CREATE orders billing 0             # the "billing" group
XREADGROUP GROUP billing c1 COUNT 10 BLOCK 5000 STREAMS orders >
XACK orders billing 1794975683643-0        # ack only after processing
XPENDING orders billing                    # delivered but not yet acked
```

:::tradeoff[A list, a Stream or a real message broker]{level=mid}
- **List**: a simple queue where losing a few jobs on a crash is fine (resending a marketing email), with one group of consumers. The lightest option.
- **Stream**: when you need acks, several consumer groups, replaying recent history, at moderate volume, and you already run Redis. Limits: the data lives in RAM (you must `XTRIM`/`MAXLEN`), and durability is only as good as Redis's persistence and asynchronous replication.
- **Kafka, RabbitMQ**: high volume, long retention on disk, a guarantee that acknowledged messages are never lost, and an ecosystem (connectors, schema registry). See [choosing a message broker](/en/posts/message-broker-va-cach-chon).
:::

## 4. Hash

A hash is a field → value map inside one key, with the listpack encoding when small and hashtable when large.

Uses: objects read or updated per field (section 1), grouped counters (`HINCRBY stats:2026-11-18 api_calls 1`), and **shopping carts**. A cart is a hash `cart:{userId}` whose fields are product IDs and whose values are quantities:

| Operation | Command |
| --- | --- |
| Add a product | `HSET cart:{u1} p100 1` |
| Increase the quantity | `HINCRBY cart:{u1} p100 2` (returns 3) |
| Number of lines in the cart | `HLEN cart:{u1}` |
| Remove a product | `HDEL cart:{u1} p200` |
| Quantity of one product | `HGET cart:{u1} p100` |
| The whole cart | `HGETALL cart:{u1}` |

Every operation is a single atomic command, with no lock needed even if the user clicks "add" in two tabs at the same time. A few more things for the real implementation:

- **Set a TTL on the whole cart** (`EXPIRE cart:{u1} 2592000`, 30 days) and extend it on every change, so abandoned carts clean themselves up.
- **Don't store prices in the cart**; read prices from the catalogue when displaying and recompute them at checkout, otherwise users keep an old price forever.
- `HINCRBY` with a negative number can bring the quantity to 0 or below; you need a Lua script "decrement, and delete the field if ≤ 0" to keep the invariant.
- The `{u1}` hash tag means other keys for the same user later on (`checkout:{u1}`) land in the same slot if you need to operate on them together in Cluster.

## 5. Set

A set is an unordered collection of unique members. The encoding is `intset` when it holds only small integers, `listpack` when small, and `hashtable` when large.

Uses:

- **Deduplication**: `SADD` returns 1 for a new member and 0 if it already exists. Examples: counting unique users who viewed a post today, marking messages as processed.
- **Likes**: `SADD likes:post:9 u1`, `SISMEMBER` to check whether someone liked it, `SCARD` to count.
- **Set operations**: mutual friends with `SINTER followers:a followers:b`, suggestions with `SDIFF`, merging with `SUNION`. Since 7.0, `SINTERCARD 2 f:a f:b LIMIT 100` only counts, without returning the whole set.
- **Random picks**: `SRANDMEMBER`, `SPOP` for lucky draws.

Limits: at most 2³² − 1 members, and **set operations are expensive**: `SINTER` is O(N × M) in the worst case (N is the size of the smallest set, M the number of sets), and `SUNION`/`SDIFF` are O(total number of members). Two sets with a million members each mean hundreds of ms of blocking the main thread.

:::pitfall[`SINTER` on two follower sets with a million members blocks Redis for everyone]{level=mid}
Computing "mutual friends" for a celebrity account with `SINTER` runs on the single command thread, and the result (possibly hundreds of thousands of members) has to go over the network. Meanwhile every other small `GET` waits. Ways to handle it: only count with `SINTERCARD ... LIMIT`; cap the input (only the 1,000 most recent followers); run it on a replica dedicated to analytics; or precompute and cache the result. For estimates (counting millions of unique users) use HyperLogLog: 12 KB for any size with a 0.81% error.
:::

## 6. Sorted set (ZSET)

Each member has a **score** (a 64-bit floating point number), and the set is ordered by score; members with the same score are ordered lexicographically. Underneath it is a skiplist + dict (a listpack when small). Reading by rank range or score range is O(log N + M).

Uses: leaderboards, top N, priority queues, **delay queues** (the score is the due time), sliding-window rate limiters (the score is each request's timestamp, `ZREMRANGEBYSCORE` drops old requests, `ZCARD` counts), secondary indexes by time.

A leaderboard:

```bash
ZINCRBY lb:2026-11 50 alice          # add points
ZREVRANGE lb:2026-11 0 9 WITHSCORES  # top 10
ZREVRANK lb:2026-11 alice            # my rank (0-based)
ZSCORE lb:2026-11 alice
```

I tried it with `alice 1500, bob 1500, carol 1800`: `ZREVRANGE` returned `carol, bob, alice`, bob's `ZREVRANK` was 1 and alice's was 2. Two players with the same score are ordered by **reverse** lexicographic order of their names, not by who got there first.

:::pitfall[On equal scores a ZSET orders by name, and packing a timestamp into the score can exceed double precision]{level=mid}
If you want "on equal points, whoever got there first ranks higher", you have to encode both into the score, for example `score = points × 10^10 + (9_999_999_999 − epochSecond)`. But the score is a `double`, which only represents integers exactly up to 2⁵³ ≈ 9 × 10¹⁵, so this formula is only correct while points stay below roughly 900,000; beyond that, two different players can be rounded to the same score. Work out the points limit up front, use a coarser time unit, or keep the tie-break in the app (fetch a few extra members around the boundary and re-sort them by a timestamp stored in a hash).
:::

## 7. Less common types worth knowing

| Type | Used for | Example |
| --- | --- | --- |
| Bitmap | flags per contiguous numeric ID, daily check-ins | `SETBIT login:2026-11-18 34 1`, `BITCOUNT` |
| HyperLogLog | approximate unique counts, 12 KB | `PFADD uv:home u1`, `PFCOUNT uv:home` |
| Geo | radius search | `GEOADD`, `GEOSEARCH ... BYRADIUS 2 km` |
| Stream | log/queue with consumer groups and acks | section 3 |
| Bitfield | many small counters inside one string | `BITFIELD` |

## 8. Case study: auto-cancel a ride after 10 minutes

### 8.1. The problem

A ride-hailing app: a customer requests a ride, and if no driver accepts it within 10 minutes, the system cancels it automatically and tells the customer "no drivers are available right now". Constraints: a few thousand rides per minute at peak; cancelling a few seconds late is acceptable; **never cancel twice** (two notifications, two refunds) and **never miss** a ride; the service runs on several instances.

### 8.2. The options

| Approach | Pros | Cons |
| --- | --- | --- |
| Scan the database every second `WHERE status = 'WAITING' AND created_at < now() - 10 minutes` | Simple, a single source of truth | Constant database load, needs an index, several instances scanning at once need locking (`SKIP LOCKED`) |
| A Redis key with a 10-minute TTL + a keyspace notification on expiry | No scanning | Notifications are pub/sub with **no guarantee**: a disconnected subscriber loses events; key expiry can be late |
| `@Scheduled`/in-memory timers in each instance | No infrastructure needed | Everything is lost on restart, no work sharing between instances |
| A message broker with delays (RabbitMQ delayed exchange, SQS delays of up to 15 minutes) | The textbook fit, with acks | More infrastructure; Kafka has no built-in delay |
| **ZSET**: the member is the `orderId`, the score is the expiry time | Fast, shared between instances, O(log N) retrieval by time | You have to handle atomic claiming, crashes and idempotency yourself |

### 8.3. A ZSET-based design

```bash
ZADD order:pending-timeout 1794976290000 order-o1   # score = now + 10 minutes (ms)
ZREM order:pending-timeout order-o1                 # a driver accepted: remove from the queue
```

Each instance runs a worker loop: fetch the rides with score ≤ now and cancel them. The first version everyone thinks of is read, then delete:

```java
List<String> due = redis.zrangeByScore(KEY, "-inf", now, 0, 50); // 1. read the due rides
redis.zrem(KEY, due.toArray(String[]::new));                     // 2. delete them
due.forEach(this::cancelOrder);                                  // 3. cancel them
```

Steps 1 and 2 are separate: four workers that all read before anyone deletes get the same list. I measured it: 2,000 rides expiring over 1 second, 4 workers, Jedis 5.2 on Redis 7.4:

```text
naive  processed=2000 distinct, duplicates=784, left=0
atomic processed=2000 distinct, duplicates=0, left=0
```

**784 rides were cancelled more than once.** The `atomic` version combines the read and the delete into one Lua script that runs atomically on the server:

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

Another way without Lua: after `ZRANGEBYSCORE`, call `ZREM` for **each** member and only process the members for which `ZREM` returned 1 (whoever manages to delete it owns it). Correct, but one round-trip per ride. `ZPOPMIN` is also atomic, but it takes elements that aren't due yet unless you check the score.

:::pitfall[Reading and then deleting from a ZSET in two separate commands makes several workers process the same items]{level=mid}
`ZRANGEBYSCORE` followed by a `ZREM` whose result you don't check is check-then-act: every worker that reads before anyone deletes gets the same elements. A test with 4 workers and 2,000 elements produced 784 elements processed more than once. You must "claim" atomically: a Lua script that reads and deletes in one command, or only process the elements for which your own `ZREM` returned 1.
:::

### 8.4. What can still go wrong

1. **A worker crashes after claiming, before cancelling**: the element is already gone from the ZSET and the ride stays `WAITING` forever. Fix it one of two ways: the claim script moves the element into a `processing` ZSET with score = now + 60 seconds (a visibility timeout) instead of deleting it, and only `ZREM processing` after processing; a job pushes back overdue elements from `processing`. Or keep an infrequent database scan (every 5 minutes) as a safety net for rides `WAITING` longer than 11 minutes.
2. **A driver accepts the ride just as the worker cancels it**: the accepting thread's `ZREM` races with the worker's claim. The database must be the source of truth, and the cancel statement must be conditional: `UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'`. Zero affected rows means the driver accepted first, so skip it. The accept statement has the opposite condition. That way the handler is **idempotent** even if it runs twice.
3. **Notifications sent twice**: send the notification only after the `UPDATE` succeeds (1 affected row), ideally through an outbox so it isn't lost if you crash halfway.
4. **Clock skew between instances**: workers compare scores with their own machine's clock. A skew of a few hundred ms only makes cancellations slightly early or late; for large skews, use Redis's `TIME` as the shared reference.
5. **Losing Redis data** (an asynchronous failover, an accidental flush): the database safety-net scan from point 1 covers this case too. This is why Redis shouldn't be the only place that knows "which rides need cancelling".
6. **One giant ZSET on Cluster** is one key on one node. With millions of elements, split it into several bucketed keys (`order:pending-timeout:{0..15}` by a hash of the orderId) and have each worker scan the buckets.

:::tradeoff[Delay queue: a Redis ZSET, a database scan or a broker with delays]{level=senior}
- **Database scan** (`SELECT ... FOR UPDATE SKIP LOCKED` on an `(status, expires_at)` index): one source of truth, nothing lost, enough for a few thousand jobs per minute. Choose this first if the load allows it.
- **ZSET**: low latency, light on the database, work naturally shared between instances. You need atomic claiming, a visibility timeout, an idempotent handler, and an infrequent database scan as a safety net because Redis can lose data.
- **A broker with delays** (RabbitMQ delayed messages, SQS, Pulsar): acks and retries built in; more infrastructure, and cancelling an already scheduled message is often hard (so the handler still has to check the state).
- For the ride-hailing problem, I'd choose a ZSET + `UPDATE ... WHERE status = 'WAITING'` + a database scan every 5 minutes as the safety net.
:::

## 9. Good habits when using Redis

- **Cut round-trips**: `MGET`/`MSET`, `HMGET`, and **pipelining** (sending many commands without waiting for each reply). 100 sequential `GET`s with a 0.5 ms RTT take 50 ms; one pipeline takes about 1 ms. A pipeline isn't atomic; if you need atomicity, use `MULTI/EXEC` or Lua.
- **Don't run long jobs on the server**: Lua scripts with big loops, O(N) commands on large collections (section 5, [part 1](/en/posts/redis-ben-trong-vi-sao-nhanh)).
- **Short TTLs for caches, and spread them** with jitter so keys don't expire all at once ([cache failures](/en/posts/su-co-cache-avalanche-breakdown-penetration)).
- **Choose the right structure** as in the sections above, instead of stuffing everything into a JSON string.
- **Hash tags** for groups of keys you need to operate on together in Cluster ([part 2](/en/posts/redis-persistence-replication-cluster)).
- **Know a command's complexity** before using it; the Redis docs state it for every command.
- **Avoid big keys**: a string over 10 KB or a collection over 5,000 members is already worth a second look; find them with `redis-cli --bigkeys`, `--memkeys`, `MEMORY USAGE`, and delete them with `UNLINK` instead of `DEL`. Details in [the big key section](/en/posts/su-co-cache-avalanche-breakdown-penetration).
- **Use structured key names**: `service:entity:{id}:field`, just short enough, so keys are easy to find and easy to restrict with prefix-based ACLs.

| Command | Complexity | Notes |
| --- | --- | --- |
| `GET`, `SET`, `HGET`, `SADD`, `SISMEMBER` | O(1) | safe |
| `ZADD`, `ZRANK`, `ZREM` | O(log N) | safe |
| `ZRANGE ... LIMIT`, small `LRANGE` | O(log N + M) | safe when M is small |
| `HGETALL`, `SMEMBERS`, `LRANGE 0 -1` | O(N) | only when you know N is small |
| `SINTER`, `SUNION`, `SORT` | O(N·M) or worse | careful on large collections |
| `KEYS`, `FLUSHALL` (synchronous) | O(N of the whole keyspace) | banned in production |

## Exercises

### Exercise 1: a monthly leaderboard with a tie-break

Task: a game has a monthly leaderboard. It needs the top 10, the current player's rank, and on equal points whoever reached that score first ranks higher. The maximum score is 100,000. Old monthly boards are kept for 3 months and then deleted.

Solution:

- Key `lb:{2026-11}`, member `playerId`. Score = `points × 10^10 + (9_999_999_999 − epochSecond when the points were reached)`. With points ≤ 100,000, the maximum score is about 10¹⁵ + 10¹⁰ < 2⁵³, so the double stays exact.
- Adding points can't use `ZINCRBY` (the timestamp part has to change too), so use Lua: read the old score, extract the points (`math.floor(score / 1e10)`), add the new points, attach the current timestamp, `ZADD`. It runs atomically on the server.
- Top 10: `ZREVRANGE lb:{2026-11} 0 9 WITHSCORES`, then the app extracts the points for display. My rank: `ZREVRANK` + 1.
- Cleanup: `EXPIREAT lb:{2026-11}` set to the end of the third month after it. If a month has tens of millions of players, this key is a big key: consider keeping only the top 10,000 with a periodic `ZREMRANGEBYRANK lb 0 -10001` and storing full scores in the database.

### Exercise 2: a distributed lock for two requests booking the same seat

Task (the Redis session's homework, paraphrased): two concurrent requests book seat A34_S012C on flight FA634; use a Redis lock so only one request is processed, without implementing the database or the booking logic.

The full solution with runnable Java code (Jedis, `SET NX PX` + unlocking with a token-comparing Lua script, 200 rounds × 8 requests with exactly one request booking each time) is in [the distributed lock review post, exercise 3](/en/posts/redis-distributed-lock-review). The key points: lock exactly the resource (`lock:seat:FA634:A34_S012C`), use a random token, compare the token on unlock, re-check the seat's state **after** acquiring the lock, and in a real system a conditional statement in the database is still the last line of defence.

## Interview questions

### Junior

:::interview[Name Redis's main data types and one use for each.]{level=junior}
String: caching JSON, counters, locks. List: recent-items lists, simple queues. Hash: objects by field, shopping carts. Set: likes, deduplication, mutual friends. Sorted set: leaderboards, delay queues. There are also Streams (queues with acks and consumer groups), Bitmaps, HyperLogLog and Geo.
:::

:::interview[How do you build a shopping cart with Redis?]{level=junior}
Each cart is a hash `cart:{userId}` with product IDs as fields and quantities as values: `HSET` to add, `HINCRBY` to increase, `HDEL` to remove, `HGETALL` to fetch the whole cart, `HLEN` to count lines. Every operation is a single atomic command. Put a TTL on abandoned carts and don't store prices in the cart.
:::

### Mid

:::interview[Do you store a user object as a hash or as a JSON string?]{level=mid}
A hash if you often read/update individual fields or several writers change different fields: an `HSET` on one field is atomic, there are no lost updates, and small hashes are more compact. A JSON string if you always read/write the whole object, the object is deeply nested, or it is a cache of an already serialized response. Updating JSON with read-modify-write needs Lua or WATCH; RedisJSON is a third option.
:::

:::interview[Why can using a List as a queue lose messages, and what do you use instead?]{level=mid}
`BRPOP` removes the element before the consumer processes it, so a consumer that dies loses it; there are no acks and no multiple consumer groups. You can patch it with `BLMOVE` into a processing list plus a cleanup job, or better, use a Stream: consumer groups, a pending list, `XACK`, `XAUTOCLAIM`. For high volume or real durability, use Kafka/RabbitMQ.
:::

:::interview[How do you build a delay queue with Redis so multiple workers don't process the same item?]{level=mid}
A ZSET with the due time as the score. Workers claim atomically: a Lua script doing `ZRANGE BYSCORE ... LIMIT` and then `ZREM` in the same call, or only processing the elements for which their own `ZREM` returned 1. Reading and deleting in two separate commands causes duplicates (I measured 784/2,000 with 4 workers). Add a visibility timeout for crashes and make the handler idempotent with a conditional statement in the database.
:::

:::interview[How does a pipeline differ from `MULTI/EXEC`?]{level=mid}
A pipeline is a client-side technique: send many commands in one go without waiting for each reply, which cuts round-trips, but the commands can interleave with other clients' commands. `MULTI/EXEC` is a server-side transaction: the commands are queued and run as one uninterrupted block, but nothing is rolled back if one command fails at runtime. They are often combined: send `MULTI ... EXEC` inside a pipeline.
:::

### Senior

:::interview[Design a leaderboard for 50 million players, with the top 100 and each player's rank.]{level=senior}
A sorted set is right for the top, but a ZSET with 50 million members is a big key (several GB, on one node, with heavy forks). Keep a ZSET only for the top N (tens of thousands), trimmed periodically; the exact rank of players outside the top comes from the database or from the score distribution (counting by score buckets gives an approximate rank, "you're in the top 12%"). Encode the tie-break into the score while respecting the 2⁵³ limit. Split by season/region so each key stays moderately sized.
:::

:::interview[When should you not use Redis for a data problem?]{level=senior}
When acknowledged writes must never be lost (money, inventory), because replication is asynchronous; when the data doesn't fit in RAM at a reasonable cost; when you need flexible queries, joins or transactions across many entities; when you need to keep messages for a long time and replay them many times (Kafka). Redis is at its best as an acceleration layer or for temporary state, with the source of truth somewhere else.
:::

:::interview[A ZSET delay queue: what happens if a worker crashes right after claiming?]{level=senior}
The element has left the ZSET and the job is dropped. Instead of deleting it outright, the claim script moves the element into a processing ZSET with the processing deadline as the score (a visibility timeout); it is deleted only when the work is done, and a job returns overdue elements. The handler must be idempotent (a conditional statement on the state) because it may run again. Add an infrequent database scan as a safety net, since Redis can also lose data on failover.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
