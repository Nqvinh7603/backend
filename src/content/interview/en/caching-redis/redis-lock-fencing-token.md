---
title: "Is a Redis lock safe across failover or GC pauses, and what do Redlock and fencing tokens solve?"
level: senior
access: pro
order: 440
subtopic: redis-patterns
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
---

## Short answer

**Not absolutely.** A failover can **lose the lock key**, and a GC pause longer than the TTL lets two processes both believe they hold the lock. **Redlock** reduces the failover risk but can't stop pauses; for correctness use a **fencing token**: the resource **rejects older tokens**.

```mermaid
flowchart TD
  Q{"Is duplicate work wrong?"} -->|"no, just costly"| R["A Redis lock is enough"]
  Q -->|"yes"| D{"Resource lives in the DB?"}
  D -->|"yes"| DB["FOR UPDATE, version column"]
  D -->|"no"| F["Fencing token,<br/>ZooKeeper or etcd"]
```

**3 points to say:**

1. A Redis lock can be lost: **the master dies before replicating**, or a process **pauses longer than the TTL** and still writes when it wakes up.
2. **Fencing token**: every lock grant carries an **increasing number**, and storage accepts a write only when `fence < :token`.
3. If the resource is in the DB, use **the DB's lock**; classify the lock as **"efficiency"** or **"correctness"** before choosing.

## 1. How does a fencing token work?

Each lock grant comes with **an increasing number** (e.g. `INCR lock:res:fence`). Every write carries the token, and storage checks it:

```sql
UPDATE inventory SET qty = :qty, fence = :token
WHERE sku = :sku AND fence < :token;
-- 0 rows updated: an old token, rejected
```

| Step | Who | Token | Result |
|---|---|---|---|
| 1 | A takes the lock, then pauses | 33 | |
| 2 | The lock expires, B takes it and writes | 34 | Succeeds |
| 3 | A wakes up and writes | 33 | **Rejected** |

A Redis lock doesn't produce a safely monotonic token across failovers, so many teams use **ZooKeeper/etcd** (zxid, revision) for this.

## 2. What if the work outlasts the TTL?

- **A watchdog** renews the TTL while the process is alive (Redisson): fewer false expiries, no protection from pauses.
- **Small steps with checkpoints**, verifying you still hold the lock before each.
- **Very long work**: state in the DB (`status = PROCESSING, owner, heartbeat_at`) instead of a lock.

## 3. When do you use the DB's own locks?

When the protected resource **lives in that DB**: `SELECT ... FOR UPDATE`, optimistic locking with a `version` column, or advisory locks (`pg_advisory_xact_lock`). Lock and data share **one transaction**, so there's no gap like with an external lock.

A Redis lock suits **avoiding duplicate expensive work** (a cron running on one instance), where an occasional duplicate doesn't break business rules.

## Follow-up questions

- **How many nodes does Redlock need?** Usually 5 independent masters, winning 3.
- **What's the Redlock debate?** Kleppmann vs antirez: Redlock relies on assumptions of bounded clock drift and delay.
- **Trap:** "Redlock is an absolutely safe distributed lock." Without fencing, a paused process can still overwrite.
