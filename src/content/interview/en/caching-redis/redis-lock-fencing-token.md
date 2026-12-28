---
status: hidden
title: "Is a Redis lock safe across failover or GC pauses, and what do Redlock and fencing tokens solve?"
level: senior
access: pro
order: 440
subtopic: redis-patterns
tier: extended
tags: [distributed-lock, fencing-token, redlock]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-replication-sentinel-cluster]
quiz:
  question: "Client A holds a Redis lock, then hits a GC pause longer than the TTL; B takes the lock and writes. A wakes up and keeps writing. What blocks A's write?"
  options:
    - "Redlock across 5 independent Redis nodes"
    - "Raising the TTL to twice the average run time"
    - "Releasing the lock with a Lua token check"
    - "A fencing token: storage rejects older tokens"
  answer: 3
  why: "The pause happens after the lock is taken, so nothing on the Redis side can know; only the resource checking an increasing token can block it. Redlock reduces failover risk but does not stop pauses."
  wrong:
    - "Redlock lowers the risk of losing the lock on failover. A pauses after taking the lock, and the 5 nodes cannot know that."
    - "A longer TTL only lowers the odds. A pause longer than the new TTL still gives two writers."
    - "The Lua token check only stops A from deleting B's lock. It does not block A's write to storage."
---

## Short answer

Not absolutely: a failover or a GC pause longer than the TTL lets two processes both think they hold it. To be correct, the store must reject old tokens.

```mermaid
flowchart TD
  Q{"Is duplicate work wrong?"} -->|"no, only costly"| R["A Redis lock is enough"]
  Q -->|"yes"| D{"Is the data in the DB?"}
  D -->|"yes"| DB["FOR UPDATE, version column"]
  D -->|"no"| F["Fencing token"]
```

**3 points to say:**

1. A Redis lock can be lost on failover or a pause.
2. Fencing token: an increasing number; old tokens are rejected.
3. Data in the DB uses the DB's own locks.

## 1. After a GC pause, a client that lost the lock still overwrites data

A takes the lock with token 33, then its JVM stops for a GC longer than the TTL. The lock expires, B takes it with token 34 and writes the stock. A resumes without knowing it lost the lock and sends its own write.

Redis cannot see any of this. Only the place receiving the write can stop it, by remembering the highest token it has seen:

```sql
UPDATE inventory SET qty = :qty, fence = :token
WHERE sku = :sku AND fence < :token;   -- 0 rows: old token, rejected
```

By the time A writes, `fence` is 34, so `34 < 33` is false and no row changes. This SQL allows one write per token; if one lock holder needs to write several times, use `<=`.

## 2. A failover can also leave two lock holders

Redis replicates asynchronously. If the master dies before copying the lock key, the promoted replica has no such lock and another client gets it at once. Redlock lowers this risk but does nothing for A in section 1.

## 3. For data in the DB, use `FOR UPDATE` or `version`

If the stock lives in the DB, choose `SELECT ... FOR UPDATE` or a `version` column: lock and data share one transaction, so there is no gap. Keep the Redis lock for work where a duplicate is only wasteful, such as a cron job that should run on one instance.

## Follow-up questions

- **What is Redlock?** Taking a lock on a majority of 5 independent Redis nodes; it reduces failover risk but does not stop pauses.
- **Where do you get a safe increasing token?** ZooKeeper or etcd (they have increasing revision numbers).
- **Trap:** Raising the TTL only makes the bug rarer. One pause longer than the new TTL still gives you two writers.
