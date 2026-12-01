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
---

## Short answer

Acquire the lock with **one atomic command** `SET lock:res <token> NX PX 30000`, with a **random token** per acquisition and **always a TTL**. Release it with a **Lua script that deletes only when the token matches**; in Java you can use **Redisson**.

```mermaid
flowchart TD
  A["SET key token NX PX"] -->|"OK"| B["Do the work"]
  A -->|"nil"| X["Someone else holds it"]
  B --> C{"Lua: token matches?"}
  C -->|"matches"| D["DEL lock"]
  C -->|"no match"| E["Delete nothing"]
```

**3 points to say:**

1. **One `SET NX PX` command**, not `SETNX` then `EXPIRE`: a crash between them leaves the lock forever; the TTL frees the lock when the process dies.
2. **Random token + Lua token check** on release, otherwise A's TTL runs out and A **deletes B's lock**.
3. Several locks: acquire in a **fixed order**, with a timeout, release all if one is missing; a Redis lock is an **"efficiency"** lock, not absolutely correct.

## 1. How do you acquire and release?

```java
String token = UUID.randomUUID().toString();
Boolean ok = redis.opsForValue().setIfAbsent("lock:order:42", token, Duration.ofSeconds(30));
if (!Boolean.TRUE.equals(ok)) throw new LockBusyException();
try { process(); }
finally { redis.execute(UNLOCK_SCRIPT, List.of("lock:order:42"), token); }
// UNLOCK_SCRIPT:
// if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end
```

## 2. Which bugs do reviews catch?

| Bug | Consequence |
|---|---|
| `SETNX` then a separate `EXPIRE` | A crash between them: a permanent lock |
| `DEL` without a token check | A's TTL expires, B takes the lock, A finishes and deletes B's lock |
| Client-side `GET` then `DEL` | Not atomic, same problem |
| `catch (Exception e) { return false; }` around acquiring | A network timeout can happen **after** Redis set the key: reporting "not acquired" is wrong, and the lock hangs until the TTL |

For the last one: distinguish **"someone else holds it"** from **"unknown"**, log the error, and consider deleting by token.

## 3. How do you take several locks at once?

- **Always acquire in a fixed order** (e.g. sorted by id) to avoid deadlocks.
- Set a **wait timeout**; if you can't get them all, **release everything**.
- Redisson has `MultiLock`. On Redis Cluster, keys in different slots can't be locked atomically with one command.

## Follow-up questions

- **What if the work outlasts the TTL?** A watchdog renews it (Redisson renews every 10 seconds when no lease time is set), plus a fencing token.
- **What happens when you can't get the lock?** State the wait time and behaviour: retry with backoff or return 409.
- **Trap:** "With a TTL it's safe." A GC pause or a slow network can make two processes both believe they hold the lock.
