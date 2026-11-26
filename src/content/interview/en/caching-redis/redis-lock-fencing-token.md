---
title: "Is a Redis lock safe across failover or GC pauses, and what do Redlock and fencing tokens solve?"
level: senior
access: pro
order: 190
tags: [distributed-lock, fencing-token, redlock]
posts: [redis-distributed-lock-review]
related: [redis-distributed-lock-basics, redis-replication-sentinel-cluster]
---

## Short answer

Not absolutely. If the master dies before replicating the lock key, the promoted replica has no lock and a second process acquires it. If the lock holder hits a GC pause longer than the TTL, the lock expires, someone else takes it, and the old process wakes up and still writes. Redlock reduces the failover risk by locking a majority of N independent nodes, but it does not protect against pauses. The correct tool for correctness is a fencing token: the target resource rejects operations carrying an older token.

## Deep dive

### Fencing tokens

Each lock grant comes with an increasing number (e.g. `INCR lock:res:fence`). Every write carries the token and the storage checks it:

```sql
UPDATE inventory SET qty = :qty, fence = :token
WHERE sku = :sku AND fence < :token;
-- 0 rows updated => stale token, rejected
```

Client A (token 33) pauses, the lock expires, B gets token 34 and writes. A wakes up, writes with 33 and is rejected. Note that a Redis lock cannot safely produce monotonic tokens across failover, so many teams use ZooKeeper/etcd (zxid, revision) for this.

### Work that outlasts the TTL

- A watchdog renews the TTL while the process is alive (Redisson). It does not stop pauses but avoids spurious expiry.
- Break the job into checkpointed steps and check you still hold the lock before each step.
- For very long jobs, use state in the DB (`status = PROCESSING, owner, heartbeat_at`) instead of a lock.

### When to use the DB's lock

When the protected resource lives in that DB: `SELECT ... FOR UPDATE`, optimistic locking with a `version` column, or advisory locks (`pg_advisory_xact_lock`). Lock and data share one transaction, so there is no gap like with an external lock. Redis locks fit avoiding expensive duplicate work (a cron running on one instance), where an occasional duplicate is not a business error.

## Tips & follow-ups

- Mention the Kleppmann vs antirez debate: Redlock relies on assumptions of bounded clock drift and delays.
- Senior point: classify the lock as "efficiency" or "correctness" before choosing a tool.
- Follow-up: how many nodes for Redlock? Typically 5 independent masters, winning 3.
- **Common misconception:** Redlock is an absolutely safe distributed lock. Without fencing, a paused process can still overwrite.
