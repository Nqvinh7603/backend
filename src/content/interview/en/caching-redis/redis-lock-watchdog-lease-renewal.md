---
title: "Work runs longer than a Redis lock TTL: can you renew (watchdog), and what are the pitfalls?"
level: senior
access: max
order: 450
subtopic: redis-patterns
tier: extended
tags: [distributed-lock, redis, lease, redisson]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-lock-fencing-token, redis-pipeline-transaction-lua]
quiz:
  question: "Lock TTL is 30s; jobs average 25s but p99 is 90s. You only raise TTL to 120s. What is the biggest risk?"
  options:
    - "Redis runs out of memory because keys live longer"
    - "A dead process still holds the lock for up to 120s and blocks others; a pause longer than the TTL still overlaps two workers"
    - "Lua scripts cannot delete keys with long TTL"
    - "Redisson does not support TTL > 30s"
  answer: 1
  why: "When the holder dies, other workers wait out the TTL, so a longer TTL means a longer wait before anyone takes over. A pause longer than the TTL still overlaps two workers; a long TTL only makes that rarer. Use a short TTL renewed by a watchdog, plus fencing."
  wrong:
    - "A lock key is a few dozen bytes; living 30 or 120 seconds makes no real difference to memory."
    - "Lua deletes the key with `DEL` like any client. The TTL length does not matter."
    - "Redisson lets you set any lease time. 30 seconds is only the watchdog default."
---

## Short answer

Yes. Set a short TTL and let a watchdog renew it with a Lua script that checks the token. Writes to critical data still need fencing.

```mermaid
flowchart TD
  L["SET NX PX"] --> W["Work"]
  W --> R{"Renew token?"}
  R -->|"yes"| W
  R -->|"crash"| X["TTL frees lock"]
```

**3 points to say:**

1. A short TTL with renewal beats one very long TTL.
2. Renew atomically, and only while the token is still yours.
3. Renewal does not replace fencing tokens.

## 1. Redisson's watchdog renews every 10 seconds

```java
RLock lock = redisson.getLock("job:report");
lock.lock();                 // no leaseTime: 30-second TTL, renewed by the watchdog
try {
    report.run();
} finally {
    lock.unlock();
}
```

A job that runs for 90 seconds keeps its lock, because every 10 seconds the watchdog sets the TTL back to 30. If the process dies nobody renews, and the lock opens within 30 seconds; with a fixed 120-second TTL, other workers could wait the full 120. Call `lock.lock(60, SECONDS)` and the watchdog is off: the lock expires after exactly 60 seconds.

## 2. Writing your own renewal: token check and `PEXPIRE` in one Lua script

If you take the lock with `SET NX PX` ([the basics](https://steelreed.com/en/interview/caching-redis/redis-distributed-lock-basics/)), renewal is up to you. With `GET` and `EXPIRE` as two commands, the lock can change hands in between and you extend someone else's. A Lua script that checks the token before `PEXPIRE` avoids that.

## 3. A hung job makes the watchdog hold the lock forever

The watchdog only knows that the process is alive. If the job is stuck on a network call with no timeout, or the code forgets `unlock()`, the lock keeps being renewed and other workers wait forever. So give the job a maximum run time, and split very long work into batches.

If the data lives in one DB, `FOR UPDATE` or a `version` column is usually enough and there is nothing to renew.

## Follow-up questions

- **Does Redlock replace a watchdog?** No. Redlock lowers the risk of losing the lock on failover; it does not renew for you or stop pauses.
- **Can you renew every second?** You can, at the cost of extra Redis load; renewing every 1/3 of the TTL is usual.
- **Trap:** A GC pause stops the watchdog thread too, so the lock still expires and two workers overwrite each other. Block that with a [fencing token](https://steelreed.com/en/interview/caching-redis/redis-lock-fencing-token/).
