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

**Not absolutely**: a failover or a GC pause longer than the TTL lets two processes both think they hold it. To be correct, use a **fencing token**: the store **rejects old tokens**.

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

## 1. How does a fencing token work?

Like queue tickets at a bank: the counter only serves numbers newer than the last one called, so someone returning with an old ticket is turned away.

```sql
UPDATE inventory SET qty = :qty, fence = :token
WHERE sku = :sku AND fence < :token;   -- 0 rows: old token, rejected
```

| Step | Who | Token | Result |
|---|---|---|---|
| 1 | A takes the lock, then pauses | 33 | |
| 2 | the lock expires, B takes it and writes | 34 | success |
| 3 | A wakes up and writes | 33 | **rejected** |

## 2. What if the job runs longer than the TTL?

- Renew automatically while the process lives (Redisson's watchdog): fewer false expiries, but no defence against pauses.
- Very long jobs: keep state in the DB (`status`, `owner`, `heartbeat_at`) instead of a lock.

## 3. When do you use the DB's lock?

When the data you protect lives in that DB: `SELECT ... FOR UPDATE` or a `version` column. Lock and data share one transaction, with no gap. A Redis lock fits avoiding costly duplicate work, such as a cron job that should run on one instance.

## Follow-up questions

- **What is Redlock?** Taking a lock on a majority of 5 independent Redis nodes; it reduces failover risk but does not stop pauses.
- **Where do you get a safe increasing token?** ZooKeeper or etcd (they have increasing revision numbers).
- **Trap:** "Redlock is an absolutely safe lock." Without fencing, a paused process can still overwrite data.
