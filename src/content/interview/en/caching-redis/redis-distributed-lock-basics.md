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

Take the lock with one command, `SET key token NX PX 30000`: a random token and always a TTL. Release it with a Lua script that deletes the key only when the token in it is yours.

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
2. Compare the token on release.
3. A Redis lock does not guarantee absolute correctness.

## 1. Take the lock with `SET NX PX` and a token

Two instances run the code below for order 42. `setIfAbsent` is `SET ... NX PX`, so only the first to arrive gets `true`; the other throws and stops.

```java
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue().setIfAbsent("lock:order:42", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) throw new LockBusyException();
try { process(); } finally { redis.execute(UNLOCK_SCRIPT, List.of("lock:order:42"), token); }
// if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
```

The 30-second TTL is there so the lock disappears if its holder dies. Split it into `SETNX` and then `EXPIRE`, and an app that dies between the two leaves the key there forever, with nobody able to take the lock again.

## 2. Release the lock with a Lua script that checks the token

A runs for 40 seconds, but the lock's TTL is 30. At second 30 the key expires and B takes the lock. At second 40 A finishes and calls `DEL`, which wipes out B's lock and lets C in. Redis doesn't remember who created a key, so nothing stops A.

That is why the key holds its owner's token and release compares it first. The compare and the delete sit in one Lua script so no other command can slip in between. A separate `GET` and `DEL` in the app still has the same bug.

## 3. Lock several orders in id order to avoid deadlock

Sort the ids and take the locks in that order. If one side takes 42 then 43 while the other takes 43 then 42, they wait for each other. Set a maximum wait, and if you can't get them all, release the ones you have.

## Follow-up questions

- **The job runs longer than the TTL?** Automatic renewal (Redisson's watchdog) plus a fencing token.
- **What if you cannot get the lock?** Retry with backoff, or return 409.
- **Trap:** A TTL and a token still don't make it safe. A GC pause or a slow network can leave two processes both believing they hold the lock.
