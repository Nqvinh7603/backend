---
title: "Redis: choosing data structures for real problems"
description: "A hash or a JSON string for an object, a shopping cart as a hash, a queue as a list or a stream, sets for likes and mutual friends, sorted sets for leaderboards, and a case study of a ZSET delay queue that auto-cancels ride requests: why read-then-delete processed 784 duplicates out of 2,000 rides."
date: 2026-11-18
area: database
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [redis-data-structures, redis-hash, sorted-set, delay-queue, redis-streams, leaderboard]
---

> **Redis** series: [1. Redis internals: why it is fast](/en/posts/redis-ben-trong-vi-sao-nhanh) · [2. Persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster) · **3. Choosing data structures for real problems**

:::summary
```mermaid
flowchart TD
  A{"What's the problem?"} -->|"Cache, counters, locks"| B["String"]
  A -->|"Edit single fields"| C["Hash"]
  A -->|"Queue without acks"| D["List"]
  A -->|"Need acks"| E["Stream"]
  A -->|"Likes, dedup"| F["Set"]
  A -->|"Rankings, delayed queues"| G["Sorted set"]
```

- The right structure means one round trip instead of five, and no race conditions.
- Hash: read or edit one field with one atomic command. JSON string: when you always read/write the whole object.
- A list used as a queue has no acks: `BRPOP` then a crash loses the message. Need acks? Use a Stream.
- Trap number one: reading then writing/deleting in two separate commands. Measured: 784 duplicate cancellations out of 2,000 rides.
- Redis is fast but can lose data; the DB stays the source of truth.

**Read on if:** your Redis code is nothing but `opsForValue().set(key, json)`.
:::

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

## 1. The problem

A ride nobody accepts within 10 minutes is cancelled automatically. Four workers each run `ZRANGEBYSCORE` to fetch due rides and only then `ZREM`: with 2,000 rides expiring within 1 second, **784 rides are cancelled more than once**, and customers get two notifications and two refunds.

## 2. Key idea

Redis is a toolbox: each data type comes with **commands that run atomically on the server**. Stuffing everything into JSON strings is using only the hammer: with `GET` → edit → `SET`, two instances editing different fields overwrite each other.

| Type | Use when | Don't use when |
| --- | --- | --- |
| **String** | serialised caches, `INCR` counters, `SET NX PX` locks | you need to edit single fields of an object |
| **Hash** | objects edited by field, carts via `HINCRBY cart:{u1} p100 2` | deeply nested objects you always read whole |
| **List** | recent items (`LPUSH` + `LTRIM`), queues where losing a few jobs is fine | you need acks or several consumer groups |
| **Stream** | acks (`XACK`), consumer groups, reclaiming abandoned work (`XAUTOCLAIM`) | high volume, long retention on disk: Kafka, RabbitMQ |
| **Set** | likes, dedup (`SADD` returns 0 if present), mutual friends | `SINTER` on two million-member sets: blocks all of Redis |
| **Sorted set** | leaderboards, top N, delayed queues (score = due time) | tie-breaking by time without encoding it in the score |

### 2.1 The two-command trap

Any "read then write" or "write then set TTL" split across two commands has a gap:

- `INCR` then `EXPIRE`: if the app dies in between, the counter lives forever and the user is blocked permanently. Combine with `MULTI/EXEC`, Lua, or `EXPIRE key ttl NX` (Redis 7) in one transaction.
- `BRPOP` removes the element before processing: a dying consumer loses the job. A reliable queue uses `BLMOVE queue processing`, then `LREM` when done.
- `ZRANGEBYSCORE` then `ZREM`: several workers get the same list. Claim atomically with Lua.

## 3. In Java

```java
static final String CLAIM = """
    local due = redis.call('ZRANGE', KEYS[1], '-inf', ARGV[1], 'BYSCORE', 'LIMIT', 0, ARGV[2])
    if #due > 0 then redis.call('ZREM', KEYS[1], unpack(due)) end
    return due
    """;                                                  // read and delete in ONE atomic command

@SuppressWarnings("unchecked")
List<String> claimDue(long nowMs, int batch) {
    return (List<String>) redis.eval(CLAIM, List.of(KEY),
            List.of(String.valueOf(nowMs), String.valueOf(batch)));
}

void cancel(String rideId) {                              // the DB is still the source of truth
    int rows = jdbc.update("UPDATE ride SET status = 'CANCELLED' WHERE id = ? AND status = 'WAITING'", rideId);
    if (rows == 1) notifier.rideCancelled(rideId);        // driver already accepted: 0 rows, skip
}
// naive: duplicates=784 / 2000   atomic: duplicates=0
```

::::deep[Delayed queues: what else can break]
| Delayed-queue approach | Gain | Cost |
| --- | --- | --- |
| Scan the DB `WHERE status = 'WAITING' AND expires_at < now()` with `SKIP LOCKED` | one source of truth, nothing lost | steady DB load; fine for a few thousand jobs a minute, consider it first |
| Key TTL + keyspace notifications | no scanning | notifications are unreliable pub/sub: a lost connection loses events |
| **ZSET** + Lua claim | low latency, work spread across instances | you handle crashes, idempotency, a safety net |
| Broker with delay (RabbitMQ, SQS) | acks, retries | more infrastructure; cancelling a scheduled message is hard |

- **Crash after claiming**: the element left the ZSET and the ride sits in `WAITING` forever. Claim into a `processing` ZSET (score = now + 60 seconds) instead of deleting outright, or scan the DB every 5 minutes for rides `WAITING` longer than 11 minutes.
- **Lost Redis data** (async failover, an accidental flush): the DB scan safety net covers this too. Redis shouldn't be the only place that knows which rides to cancel.
- **Duplicate notifications**: only send after a successful `UPDATE`, ideally through an outbox.
- **A huge ZSET on Cluster** is one key on one node: split into buckets `order:pending-timeout:{0..15}`.
- **Cart hashes**: a 30-day TTL extended on every edit; never store prices in the cart; a negative `HINCRBY` needs a Lua "decrement, delete the field at ≤ 0".
::::

## 4. Working with AI

**Delegate to AI:** Lua scripts for multi-step operations, tests with many workers claiming at once, measuring `MEMORY USAGE` of two storage options.

**Check yourself:**

- [ ] No read-modify-write of JSON objects; edit fields with `HSET`, or delete the cache after writing the DB.
- [ ] `INCR` + `EXPIRE` and `ZRANGEBYSCORE` + `ZREM` live in one Lua script or transaction.
- [ ] Queues needing acks use a Stream or a broker, not plain `BRPOP`.
- [ ] No `SINTER`, `SMEMBERS`, `HGETALL` on collections that can grow large.

## 5. Exercises

### Exercise 1: A monthly leaderboard with tie-breaking

You need the top 10, the current player's rank, and ties broken by who reached the score first. Max score is 100,000. Old monthly boards are kept 3 months, then deleted. AI suggests `ZINCRBY lb 50 alice`. Is that enough?

::::deep[Solution to Exercise 1]
- No: with `ZINCRBY`, ties sort by member name, not by time.
- Score = `points × 10^10 + (9_999_999_999 − epochSecond when reached)`. With points ≤ 100,000 the max score is ~10¹⁵ < 2⁵³, so a double stays exact.
- Add points with Lua: read the old score, extract points (`math.floor(score / 1e10)`), add, combine with the new timestamp, `ZADD`.
- Top 10: `ZREVRANGE lb:{2026-11} 0 9 WITHSCORES`; rank: `ZREVRANK` + 1. Cleanup: `EXPIREAT` at the end of the third month. With tens of millions of players keep only the top 10,000 (`ZREMRANGEBYRANK`) and full scores in the DB.
::::

### Exercise 2: Review an email queue that's "simple and reliable"

AI wrote the consumer `String job = redis.opsForList().rightPop("mail:queue", Duration.ofSeconds(5)); send(job);`, describing it as "reliable, no lost emails". During deploys a few dozen emails vanish. Why? How do you fix it?

::::deep[Solution to Exercise 2]
- `BRPOP` removes the element before `send` runs; an instance killed during a deploy between the two steps loses the job silently.
- Light fix: a reliable queue with `BLMOVE mail:queue mail:processing RIGHT LEFT 5`, then `LREM mail:processing 1 job` after sending, plus a cleanup job requeueing elements stuck in `processing`.
- Proper fix: a Stream with a consumer group, `XACK` after sending, `XAUTOCLAIM` to reclaim abandoned work. `send` must be idempotent since it can repeat.
::::

## Summary

- Each data type has atomic server-side commands; use them instead of read-modify-write in the app.
- Hashes for objects edited by field; JSON when you always read/write the whole object.
- Lists have no acks; need acks, use a Stream or a broker.
- Two separate commands leave a gap: combine with Lua or `MULTI/EXEC`.
- The DB is the source of truth; Redis has a safety net behind it.

Further reading: [Reviewing a Redis distributed lock](/en/posts/redis-distributed-lock-review).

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
