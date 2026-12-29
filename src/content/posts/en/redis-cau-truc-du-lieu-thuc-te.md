---
title: "Redis: choosing data structures for real problems"
description: "Four workers cancel expired rides together, and 784 of 2,000 rides get cancelled more than once. Fix that first, then move on to carts, an email queue, likes and leaderboards to see which Redis structure suits each job."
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
Each Redis data type comes with commands that finish a whole job on the server. Pick the right type and you save network round trips, and you avoid the bugs that come from reading in one command and writing in another. Anything you can't afford to lose still needs a copy in the database.
:::

::::sheet
### Storing an object as a hash or a JSON string
Use a **hash** to read or change single fields without a race condition. Use a JSON string if you always read and write the whole object.

| Need | JSON string | Hash |
| --- | --- | --- |
| Read username | `GET` the whole string | `HGET` one field |
| Update age | Read, change, write back; race condition | `HSET`, atomic |
| Get everything | `GET`, one command | `HGETALL` |

### String, list and stream for counters and queues
Strings suit caches, counters and locks. A list has no acks, so a consumer that dies after `BRPOP` loses the job. For acks and several consumer groups, use a **stream**.

```bash
INCR rl:u1:202611181030   # rate-limit counter
LPUSH queue job1          # List: no ack
XADD orders * id o1       # Stream
XREADGROUP GROUP billing c1 STREAMS orders >
XACK orders billing <id>  # ack only when done
```

### What hash, set and sorted set are for
Each type suits one kind of problem.

- A hash stores a cart: `HINCRBY cart:{u1} p100 2`.
- A set stores likes and removes duplicates; `SINTER` on big sets blocks the main thread.
- A **sorted set** suits leaderboards, top N and delay queues.
- Equal scores are ordered by member name.

### Cancelling a ride after 10 minutes with a sorted set
The member is the `orderId`, the score is the expiry time. Workers read and remove in one Lua script (an **atomic claim**). Two separate commands double-cancelled 784 of 2,000 rides.

```mermaid
flowchart TD
  A["ZADD: score = now + 10 min"] --> B["Worker: Lua ZRANGE + ZREM"]
  B --> C["UPDATE ... WHERE status = 'WAITING'"]
  C -->|1 row| D["Notify via outbox"]
  C -->|0 rows| E["Driver accepted, skip"]
  F["DB scan every 5 min"] -.->|safety net| C
```

### Fewer round trips, no big keys, no O(N) commands
Call Redis less often, avoid long commands, and control every key's size and TTL.

| Habit | How |
| --- | --- |
| Fewer round trips | `MGET`, pipelining |
| Avoid big keys | find with `--bigkeys`, delete with `UNLINK` |
| Spread cache TTLs | add jitter |
| Avoid O(N) commands | ban `KEYS` in production |

### Remember
- With `INCR` and a separate `EXPIRE`, the key may live forever.
- Pipelines aren't atomic; use `MULTI/EXEC` or Lua if you need that.
- Redis is fast but can lose the last few writes.
- Work you can't lose needs a copy in the database.
### Interview points
- Hash or JSON string? → A hash for single fields, JSON for the whole object.
- What does a list queue lack? → Acks and multiple consumer groups.
- How do you stop workers processing an item twice? → Claim it with Lua, or only when `ZREM` returns 1.
### Common mistakes
- Reading JSON, changing one field and writing it back, which loses other updates.
- Running `SINTER` on two million-member sets while every `GET` waits.
- Keeping rides to cancel only in Redis, not in the database.
::::

A ride app has a rule: if no driver accepts within 10 minutes, the ride is cancelled. You put ride ids into a sorted set, scored by expiry time. Every second, four workers fetch the ones that are due with `ZRANGE ... BYSCORE`, cancel them, then remove them with `ZREM`.

Let 2,000 rides expire within the same second and 784 of them are cancelled more than once. Customers get two notifications, and some are refunded twice.

## Sorted set and Lua script to avoid cancelling a ride twice

A sorted set suits this job: it is always ordered by score, so finding what is due is quick. The bug is in the time between the read and the removal. The first worker has read the list but hasn't removed anything yet, and the other three read exactly the same list.

Redis runs a Lua script from start to finish without letting any other command in. Put the read and the removal in one script and only one worker gets each ride:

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

Look at the `UPDATE` in `cancel` too. A driver may tap accept just as the worker is cancelling, so the condition `status = 'WAITING'` in the database is what decides. If no row changes, the worker moves on and sends the customer nothing.

One case is left. If a worker takes a ride off the set and dies before the `UPDATE`, or Redis fails over and loses its last few writes, that ride stays `WAITING` forever. A job that scans the database every 5 minutes for rides that have waited over 11 minutes covers both cases.

And if you need that scan anyway, ask whether you need the sorted set. For a few thousand jobs a minute, scanning the rides table with `FOR UPDATE SKIP LOCKED` is enough, and the ride's status lives in one place. I would add Redis only once those scans start to weigh on the database.

## Race conditions in INCR counters and JSON carts

Doing one job with two separate commands causes bugs in other places too.

Limiting API calls with `INCR` and then `EXPIRE` is one. If the app dies between them, the counter never expires and that user is blocked for good. Put both in `MULTI/EXEC` or in Lua.

A cart stored as a JSON string has it too. A customer opens two tabs, each reads the cart, adds an item and writes it back, and the later write wipes out the other tab's item. With a hash, each item is a field, and adding two of item A is just `HINCRBY cart:{u1} p100 2`, with nobody reading the whole cart. I still use a JSON string for things that are always read and written whole, like a cached query result.

## List and stream when Redis is your queue

A list is the shortest way to a queue: `LPUSH` at one end, `BRPOP` at the other. But `BRPOP` deletes the item as it hands it over, so if the consumer dies halfway, the job goes with it.

Streams solve this. The consumer calls `XACK` only when the job is done. If a job has been left hanging too long, another consumer takes it over with `XAUTOCLAIM`, and several groups can read the same stream. I use a list only where losing a few jobs doesn't matter. For large volumes, or work that must sit on disk for long, see [Kafka or RabbitMQ](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/).

## Set for likes, sorted set for leaderboards

A set holds no duplicates, so when `SADD` returns 0 you know this person has already liked the post. It can also find mutual friends with `SINTER`, though intersecting two sets of a million members makes every other command wait.

A leaderboard uses a sorted set: points are the score, and the top 10 is one command. Players with equal points are ordered by name. If whoever got there first should rank higher, you have to combine the time with the score, as in exercise 1.

When you aren't sure, follow this chart:

```mermaid
flowchart TD
  A{"What's the problem?"} -->|"Cache, counters, locks"| B["String"]
  A -->|"Edit single fields"| C["Hash"]
  A -->|"Queue without acks"| D["List"]
  A -->|"Need acks"| E["Stream"]
  A -->|"Likes, dedup"| F["Set"]
  A -->|"Rankings, delayed queues"| G["Sorted set"]
```

## Exercises

### Exercise 1: A monthly leaderboard with a sorted set

You need the top 10, the current player's rank, and on equal points whoever got there first goes on top. The maximum is 100,000 points. Old months are kept for 3 more months, then deleted. AI suggests `ZINCRBY lb 50 alice`. What is missing?

::::deep[Solution to Exercise 1]
`ZINCRBY` adds the points correctly, but ties are ordered by name.

Set the score to `points × 10^10 + (9_999_999_999 − epochSecond when reached)`. With at most 100,000 points the score is around 10¹⁵, below 2⁵³, so a double still holds it exactly. Add points in Lua: read the old score, take the points out with `math.floor(score / 1e10)`, add, attach the new time and `ZADD`.

The top 10 is `ZRANGE lb:{2026-11} 0 9 REV WITHSCORES`, and the rank is `ZREVRANK` plus 1. Set `EXPIREAT` to the end of the third month so Redis deletes the board itself. With tens of millions of players, keep only the top 10,000 with `ZREMRANGEBYRANK` and leave the full scores in the database.
::::

### Exercise 2: An email queue on a Redis list loses jobs on deploy

AI writes the consumer `String job = redis.opsForList().rightPop("mail:queue", Duration.ofSeconds(5)); send(job);` and calls it "reliable, never loses an email". Every deploy, a few dozen emails go missing. Why, and how do you fix it?

::::deep[Solution to Exercise 2]
`rightPop` removes the job from the list before `send` runs. If the deploy stops the instance between those two steps, the email is gone without a trace.

The smallest fix: `BLMOVE mail:queue mail:processing RIGHT LEFT 5`, then `LREM mail:processing 1 job` after sending, plus a job that pushes back anything stuck in `processing` for too long.

I would move to a stream with a consumer group: `XACK` after sending, and `XAUTOCLAIM` to pick up abandoned jobs. Either way an email that was already sent may be sent again, so `send` has to recognise duplicates.
::::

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
