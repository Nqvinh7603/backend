---
title: "How do you implement a basic Redis distributed lock correctly?"
level: mid
access: pro
order: 120
tags: [distributed-lock, redis]
posts: [redis-distributed-lock-review]
related: [redis-lock-fencing-token, redis-pipeline-transaction-lua]
---

## Short answer

Acquire with one atomic command, `SET lock:res <token> NX PX 30000`, using a random token unique to each acquisition, and always with a TTL so the lock frees itself if the process dies. Release with a Lua script that deletes only when the token matches, so you never delete someone else's lock. In Java you can use Redisson instead of hand-rolling it.

## Deep dive

```java
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue()
    .setIfAbsent("lock:order:42", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) throw new LockBusyException();
try { process(); }
finally {
    redis.execute(UNLOCK_SCRIPT, List.of("lock:order:42"), token);
}
// UNLOCK_SCRIPT:
// if redis.call('GET', KEYS[1]) == ARGV[1]
// then return redis.call('DEL', KEYS[1]) else return 0 end
```

Common bugs in code review:

- `SETNX` followed by a separate `EXPIRE`: a crash between them leaves a lock forever.
- `DEL` without a token check: A's TTL expires, B takes the lock, A finishes and deletes B's lock.
- `GET` then `DEL` on the client: not atomic, same problem.
- `catch (Exception e) { return false; }` around acquire: a network timeout can fire after Redis has already set the key. Returning "not acquired" is wrong (you may actually hold it), and that lock hangs until its TTL. Distinguish "held by someone else" from "unknown", log the error, and consider deleting by token.

Acquiring several locks: always lock in a fixed order (e.g. sorted by id) to avoid deadlock, use a wait timeout, and release everything if you only got some. Redisson has `MultiLock`. In Redis Cluster, keys in different slots cannot be locked atomically with one command.

## Tips & follow-ups

- Follow-up: what if the work outlasts the TTL? A watchdog renews it (Redisson renews every 10s when no lease time is set), plus a fencing token.
- Senior point: a Redis lock is an "efficiency" lock (avoid duplicate work), not an absolute "correctness" lock.
- State the wait time and what happens when you cannot acquire (retry with backoff or return 409).
- **Common misconception:** a TTL makes it safe. A GC pause or slow network can make two processes both believe they hold the lock.
