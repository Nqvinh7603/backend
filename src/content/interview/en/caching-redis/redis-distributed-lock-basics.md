---
title: "How do you implement a basic Redis distributed lock correctly?"
level: mid
access: pro
order: 410
subtopic: redis-patterns
tags: [distributed-lock, redis]
posts: [redis-distributed-lock-review]
related: [redis-lock-fencing-token, redis-pipeline-transaction-lua]
quiz:
  question: "A takes a lock with `SET lock:x tokenA NX PX 30000` but runs for 40 seconds, then releases with `DEL lock:x`. B holds the lock by then. What happens?"
  options:
    - "A deletes B's lock; release must use Lua to compare the token first"
    - "Redis rejects the `DEL` because A did not create the key"
    - "Nothing, since `NX` guarantees only one process holds the lock"
    - "It cannot happen, since `PX` extends the lock while A runs"
  answer: 0
  why: "A's lock already expired and the key now belongs to B, and `DEL` does not check the owner. A Lua script deletes only when the value equals your token; `PX` only sets a TTL, it never extends it."
  wrong:
    - "Redis does not track who created a key. `DEL` removes any key that exists."
    - "`NX` only checks when the key is set. After 30 seconds the key expires and B takes the lock while A still runs."
    - "`PX` sets the TTL once. Extending it needs your own watchdog that calls `PEXPIRE` again."
---

## Short answer

Take the lock with **one command** `SET lock:res <token> NX PX 30000`: a **random token** and **always a TTL**. Release it with a **Lua script that deletes only when the token matches**.

```mermaid
flowchart TD
  A["SET key token NX PX"] -->|"OK"| B["Do the work"]
  A -->|"nil"| X["Someone else holds it"]
  B --> C{"Lua: token matches?"}
  C -->|"matches"| D["DEL lock"]
  C -->|"does not match"| E["Delete nothing"]
```

**3 points to say:**

1. One `SET NX PX` command, not `SETNX` and `EXPIRE` separately.
2. Compare the token on release, or you delete someone else's lock.
3. A Redis lock does not guarantee absolute correctness.

## 1. How do you take and release the lock?

Like a meeting-room key tagged with the borrower's name: you only return it after checking it is your name on the tag.

```java
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue().setIfAbsent("lock:order:42", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) throw new LockBusyException();
try { process(); } finally { redis.execute(UNLOCK_SCRIPT, List.of("lock:order:42"), token); }
// if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
```

## 2. What do code reviews usually catch?

| Mistake | Result |
|---|---|
| `SETNX` then `EXPIRE` separately | a crash in between: the lock lives forever |
| `DEL` without checking the token | A expires, B takes the lock, A deletes B's lock |
| `GET` then `DEL` on the client | not atomic, same problem |

## 3. How do you take several locks at once?

Always take them in a **fixed order** (sort by id) to avoid deadlock, with a maximum wait; if you cannot get them all, release everything.

## Follow-up questions

- **The job runs longer than the TTL?** Automatic renewal (Redisson's watchdog) plus a fencing token.
- **What if you cannot get the lock?** Retry with backoff, or return 409.
- **Trap:** "A TTL makes it safe." A GC pause or a slow network can make two processes both believe they hold the lock.
