---
title: "How do you design a job that processes millions of records across many workers, and what if a lease expires mid-way?"
level: senior
access: pro
order: 620
subtopic: distributed-jobs
tags: [batch, lease, fencing, scheduling]
posts: [lap-lich-job-phan-tan-quartz-cluster]
related: [distributed-scheduled-jobs-quartz-shedlock, idempotency-distributed-systems, redis-lock-fencing-token]
quiz:
  question: "Worker A claims a chunk with a 60-second lease, then hits a 90-second GC pause; worker B has re-claimed the chunk. A wakes up and tries to write. What stops A?"
  options:
    - "`FOR UPDATE SKIP LOCKED` aborts A's transaction once the lease expires"
    - "Nothing needed: A and B produce the same result, so writing twice is harmless"
    - "The JVM interrupts A's thread when the lease in the DB expires"
    - "Fencing: the write carries `WHERE owner = ?` or an increasing token, so A is rejected"
  answer: 3
  why: "An expired lease does not stop the old worker; only a condition on the write itself (fencing) rejects it. `SKIP LOCKED` only helps claim chunks and knows nothing about the lease expiring."
---

## Short answer

A **planner** splits the work into chunks and **many workers claim chunks with a lease** (`FOR UPDATE SKIP LOCKED`). When a worker's GC pause outlasts its lease, **fencing** stops it from writing results and **per-task idempotency** (a `UNIQUE` table) stops duplicate side effects.

```mermaid
flowchart TD
  P["Planner splits chunks"] --> Q["Chunk table PENDING"]
  Q -->|"FOR UPDATE SKIP LOCKED"| W["Worker holds lease"]
  W -->|"each email"| U["UNIQUE campaign_id + user_id"]
  W -->|"write only if owner = me"| D["Chunk DONE"]
```

**3 points to say:**

1. A **planner** creates chunks, many **workers claim them with a lease** + `SKIP LOCKED`; work backwards from the **provider's quota** before optimizing code.
2. A GC pause longer than the lease leaves the old worker running: **fencing** (`WHERE owner = ?` or an increasing token) blocks its writes.
3. Fencing can't undo work already done: **per-task idempotency** via a `UNIQUE` table blocks duplicate sends.

## 1. Emailing 10 million users takes 2 days: where's the bottleneck?

- 2 days / 10 million ≈ **17 ms/email** sequentially: the bottleneck is **waiting on the network**, so parallelising is right.
- The real limit is **the provider's quota**: 1,000 emails/s ≈ almost 3 hours; faster needs a bigger plan or several providers.
- Work backwards from the external rate limit **before** optimising code.

## 2. How do workers claim chunks?

```sql
UPDATE chunk SET owner = :me, lease_until = now() + interval '5 min', attempts = attempts + 1
WHERE id = (SELECT id FROM chunk WHERE status = 'PENDING'
              OR (status = 'RUNNING' AND lease_until < now())
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id, from_user_id, to_user_id;
```

- A chunk has **a status, attempt count, last error**.
- After N failures → `FAILED` for a human to look at, no infinite retries.

## 3. A 6-minute GC pause with a 5-minute lease?

The old worker wakes up and keeps sending, the new worker sends too → **duplicates**.

- **Fencing**: `UPDATE chunk SET status='DONE' WHERE id = ? AND owner = ?` (or an increasing fencing token): the old worker can't record its result.
- **Heartbeat**: renew the lease periodically and check you still hold it before each small batch.
- Fencing **can't undo work already done**: each email has a `campaign_id + user_id` key in a `UNIQUE` table, so the second send is blocked there.

## Follow-up questions

- **Why not Kafka?** You can: one message per chunk, the consumer group replaces the lease; you still need idempotency.
- **Operating the campaign?** Progress metrics (chunks DONE/total), throughput, error rate; pause/resume.
- **Trap:** "A Redis lock with a TTL guarantees only one worker runs." A pause longer than the TTL breaks that; you need a fencing token.

::::deep[This is the limit of every TTL-based distributed lock]
A TTL lock only says "nobody else can take the lock **during this window**". The process holding it can be stopped (GC, swapping, a paused VM) for longer than the TTL without knowing. The only safe approach is for **the system receiving the write** (DB, storage) to check: every lock grant carries an increasing number (fencing token), and the writer rejects tokens older than the largest it has seen.
::::
