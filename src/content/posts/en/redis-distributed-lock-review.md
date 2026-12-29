---
title: "Reviewing a Redis distributed lock: six common bugs"
description: "Reading a ticketing project's Redis lock the way you would review a pull request. Five bugs are in the code, the sixth is still there after the code is fixed, and the last part covers when to drop this lock and use the database's own."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: backend-advanced
tags: [redis, distributed-lock, lua-script, fencing-token, redlock, code-review]
---

> **Caching** series: [1. Cache-aside and invalidation](/en/posts/cache-aside-va-invalidation) · [2. Cache failures: avalanche, breakdown, penetration](/en/posts/su-co-cache-avalanche-breakdown-penetration) · **3. Reviewing a Redis distributed lock**

:::summary
A Redis lock has to store a random token for its holder, and releasing it has to compare that token in one atomic command. Done perfectly, it is still a lock with a time limit, so a holder that was paused for long can wake up and overwrite the next one. When the thing you are protecting is a database row, use the database's own lock.
:::

::::sheet
### Locking to avoid duplicate work or to keep data correct
When reviewing, first ask whether the lock only avoids duplicate work or keeps data correct.

| Kind | Example | What you need |
| --- | --- | --- |
| Efficiency | Two pods send the same email | One node with `SET NX PX` |
| Correctness | One seat is sold twice | Add a fencing token |

### Acquire with SET NX PX, release with a Lua script
Acquire with one `SET` that carries a random token and a TTL. To release or extend the lock, a Lua script compares the token first.

```lua
-- SET lock:order:42 <uuid> NX PX 30000
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
```

### Five code bugs in a hand-written Redis lock
The sample stores `1` and calls `DEL` without comparing a token, so it deletes someone else's lock and two clients enter the **critical section**.

- The TTL is multiplied by 1000 twice, so 5 minutes becomes 9.5 years
- Locks taken in parallel leave each side holding half and retrying (**livelock**)
- `unlock` runs asynchronously on an unbounded thread pool
- Retries have no jitter, and `catch` returns `false` even when Redis is down

### Redis lock expiry during work and fencing tokens
A Redis lock is a **lease**, so it expires on its own. A GC pause or failover can leave two holders, so the resource must check a **fencing token**.

```mermaid
sequenceDiagram
  participant A
  participant B
  participant DB
  A->>A: lock, token 1, then GC pause
  B->>DB: TTL expired, B locks, writes token 2
  A->>DB: wakes up, writes token 1
  DB-->>A: rejected since 1 is below 2
```

### When to use a database lock instead of a Redis lock
If two requests write the same row, use a database lock. It is released when the transaction ends or the connection dies.

```mermaid
flowchart TD
  A{"What needs locking"} -->|"A DB row"| B["Conditional UPDATE, unique"]
  B --> C["version or FOR UPDATE"]
  A -->|"External API, file, job"| D["Redis lock + token"]
```

### Remember
- Acquire with `SET key token NX PX ttl`, release with a Lua script that compares the token.
- If you need several locks, take them one by one in sorted order.
- Configure times as a `Duration` (`30s`), never as a `long` without a unit.
- For correctness, the resource being written must check a fencing token.
### Interview points
- Why must unlock use Lua? → To compare the token and delete the lock in one atomic step.
- Is Redlock enough for correctness? → No, a paused client can still wake up and overwrite data.
- When is a Redis lock unnecessary? → When the data is a database row.
### Common mistakes
- Believing a Redis lock alone keeps the data correct.
- Failing halfway through, then releasing locks you don't hold.
- Catching `InterruptedException` in the retry loop's `catch (Exception)` and ignoring it.
::::

A pull request in a ticketing project contains this, described as "prevents selling the same seat twice":

```java
boolean lock(String key, long ttl) {
    return redis.opsForValue().setIfAbsent(key, 1, ttl, TimeUnit.MILLISECONDS);
}

void unlock(String key) {
    redis.delete(key);
}
```

Let A take the lock for 200 ms and then get paused for 300 ms by garbage collection. The lock expires and B takes it. A wakes up, finishes its work and calls `unlock`, which deletes B's lock. Then C arrives and gets it too. B and C are now selling the same seat.

## The lock value must be the holder's random token

The value of the lock is `1`, the same for everyone, so `unlock` has no way to know whether the lock in Redis is still its own. That is the first bug.

Generate a random token each time and store it as the value: `SET lock:order:42 <token> NX PX 30000`. To release, compare the token and only then delete. Both steps have to be in one Lua script, because the lock may expire right between them. Redis 8.4 has a command for exactly this, `DELEX key IFEQ <token>`, and Valkey 9 has `DELIFEQ`. Extending the lock needs the same comparison.

## Four more bugs: TTL, multiple locks, async unlock, retry

Read on through the methods that call `lock` and you find four more bugs:

1. The time limit is multiplied by 1000 twice, in two different classes. The config says 300,000, meaning 5 minutes, and by the time it reaches Redis it is 9.5 years. Declare it as a `Duration` and write `ttl: 30s`, and there is nothing left to mix up.
2. When booking several seats, the locks are taken in parallel. Two customers who share a few seats each end up holding half, both fail, retry and fail again. Take them one by one in sorted order, and if you fail halfway, release only the locks you hold.
3. `unlock` is handed to a thread pool. The method has returned while the lock is still there, and nobody hears about a failed release. That pool has no thread limit either, so when Redis is slow it keeps adding threads until the service dies. Release in `finally`.
4. The waiting loop catches every exception and returns `false`. If Redis is down, customers see "seat is busy". Give the whole loop a deadline, sleep a random time between attempts, and let connection errors out.

## Redis lock expiry during work and fencing tokens

With those five bugs fixed, a sixth remains: two clients can still hold the lock at once. In the example at the start, even when A no longer deletes B's lock, A still wakes up after its lock has expired and still writes to the database. Any lock with a time limit has this problem. A Redis failover causes it too, when the replica hasn't received the lock that was just written.

In a test with a 100-seat flight, a lock that lasts 5 ms and 10 ms of work per booking, 311 tickets were sold.

To stop this, the place that receives the write has to check for itself. Every time the lock is granted it comes with an increasing number called a fencing token. The seat table remembers the largest number it has seen and refuses anything smaller:

```java
try (var lease = lock.tryAcquire("order:" + orderId, Duration.ofSeconds(30), Duration.ofSeconds(2))
        .orElseThrow(() -> new OrderBusyException(orderId))) {      // busy -> 409
    // critical section: short, every outbound call has a timeout
    int rows = jdbc.update("""
        UPDATE seat SET holder = ?, fence = ? WHERE id = ? AND fence < ?""",
        userId, lease.fence(), seatId, lease.fence());              // fencing token at the resource
    if (rows == 0) throw new StaleLeaseException(seatId);           // stale token: someone else wrote
}   // close(): Lua compares the token then DELs, synchronously
// B writes with token 2: true; A wakes up and writes with token 1: false
```

With a version check like this on the write, the same test sold exactly 100 tickets.

Redisson already handles the holder's token and renews the lock every 10 seconds if you don't set a limit, so it beats writing your own. Its `RFencedLock` even hands out the increasing number. But when the JVM pauses, the renewal pauses with it, and comparing the numbers in the seat table is still your job. Redlock, which takes the lock on a majority of several Redis nodes, survives a dead node and doesn't help with a paused client.

## When to use a database lock instead of a Redis lock

Before approving, ask the author what happens when the lock fails. If two machines just send the same report, a lock on one Redis node with a random token is enough. If one seat could be sold to two people, don't rely on the Redis lock alone.

For seats, what you are protecting is a row in a table. Run `UPDATE ... WHERE holder IS NULL`, check whether a row changed, and you are done; the lock goes away when the transaction ends. I keep Redis locks for work outside the database, such as calling a partner's API or running a job on a single machine. The ways to lock inside the database are in [optimistic and pessimistic locking](https://steelreed.com/en/posts/optimistic-va-pessimistic-locking/).

## Exercises

### Exercise 1: Is a Redis lock needed to hold one to four seats

The seat-hold API takes 1 to 4 seats per call, stored in `seat(flight_id, seat_no, holder, held_until)` on PostgreSQL. AI suggests a Redis lock per seat. What do you answer?

::::deep[Solution to Exercise 1]
It isn't needed. Holding a seat means writing to those very rows, so let the database lock them:

```sql
BEGIN;
SELECT seat_no FROM seat
WHERE flight_id = :f AND seat_no = ANY(:seats) AND (holder IS NULL OR held_until < now())
ORDER BY seat_no            -- fixed order: no deadlocks between overlapping requests
FOR UPDATE;
-- enough seats: UPDATE ... SET holder = :user, held_until = now() + interval '10 minutes'; otherwise ROLLBACK
COMMIT;
```

`ORDER BY` makes two customers with overlapping seats lock in the same order, so they never wait on each other in a circle. For a single seat, one `UPDATE ... WHERE holder IS NULL` and a look at the row count will do.

I would change my mind if holding a seat also had to call another system outside the transaction. Then use a Redis lock, with a fencing token stored in the `seat` table.
::::

### Exercise 2: A Redis lock still there hours after the pod died

At 23:00 a pod runs out of memory and is killed. From then on everyone booking flight FA634 gets "busy" until morning. `PTTL lock:flight:FA634` returns `299999987654`. The config is `ttl: 300000`, and the code has `lockTTL = ttlInSecond * 1000` followed by `lock(key, lockTTL * 1000)`. What happened, what do you do right now, and where is the fix?

::::deep[Solution to Exercise 2]
The limit was multiplied by 1000 twice: 300,000 became 300,000,000,000 ms, about 9.5 years. The pod died holding the lock, so nobody released it.

Right now, make sure nobody is still working on that flight, then `DEL lock:flight:FA634`. Scan the other `lock:*` keys for absurd `PTTL` values.

The real fix is configuring it as a `Duration`, with `@Validated` limiting it to between 1 second and a few minutes so the app refuses to start with a wrong number. Add a test that reads `PTTL` right after taking the lock.
::::

## Useful phrases for interviews

- "The first question I ask is whether this lock is for efficiency or for correctness."
- "Every acquisition gets a random token, and we release with a Lua script that compares it before deleting."
- "A Redis lock is a lease: it expires whether or not you're finished, so the critical section has to be short."
- "On a failover with asynchronous replication, a lock that was just granted can disappear."
- "For correctness, the resource itself has to reject stale writers, which is what fencing tokens are for."
- "We acquire multiple locks in a fixed sorted order and release only the ones we actually hold."
- "If the data is a database row, I'd rather use a conditional update or SELECT FOR UPDATE than a Redis lock."
- "Durations in config should carry their unit, like 30s, so nobody multiplies by a thousand twice."
