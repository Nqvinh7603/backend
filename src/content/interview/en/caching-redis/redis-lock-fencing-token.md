---
title: "Is a Redis lock safe across failover or GC pauses, and what do Redlock and fencing tokens solve?"
level: senior
access: pro
order: 440
subtopic: redis-patterns
tags: [distributed-lock, fencing-token, redlock]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-replication-sentinel-cluster]
---

## Short answer

**Not absolutely.** If the master dies before replicating the lock key, the promoted replica **has no lock** and a second process gets it. If the lock holder hits a **GC pause longer than the TTL**, the lock expires, someone else takes it, and the old process wakes up and **still writes**. **Redlock** reduces the failover risk (lock a majority of N independent nodes) but doesn't stop pauses. For correctness, use a **fencing token**: the target resource **rejects operations carrying an older token**.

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

## Summary

- A Redis lock can be lost on failover or a pause.
- Redlock lowers the failover risk, not the pause risk.
- Fencing token: storage rejects old tokens.
- Resources in a DB: use the DB's locks.
- Classify the lock as "efficiency" or "correctness" before choosing.

## Follow-up questions

- **How many nodes does Redlock need?** Usually 5 independent masters, winning 3.
- **What's the Redlock debate?** Kleppmann vs antirez: Redlock relies on assumptions of bounded clock drift and delay.
- **Trap:** "Redlock is an absolutely safe distributed lock." Without fencing, a paused process can still overwrite.
