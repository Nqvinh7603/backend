---
title: "How do you design a job that processes millions of records across many workers, and what if a lease expires mid-way?"
level: senior
access: max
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
  wrong:
    - "`SKIP LOCKED` only skips locked rows when claiming a chunk. It knows nothing about leases and aborts nothing."
    - "Writing twice is harmless only for idempotent work. A may overwrite B's result or repeat an email or a payment."
    - "The JVM knows nothing about a lease row in the DB. A's thread simply carries on after the pause."
---

## Short answer

A **planner** splits the work into chunks, and **many workers claim chunks with a lease** (a time-limited right to hold them). If a worker pauses past its lease, **fencing** blocks it from writing results, and a **`UNIQUE` key** per task blocks duplicate sends.

```mermaid
flowchart TD
  P["Planner splits chunks"] --> Q["Chunk table PENDING"]
  Q -->|"FOR UPDATE SKIP LOCKED"| W["Worker holds lease"]
  W -->|"each email"| U["UNIQUE campaign_id + user_id"]
  W -->|"write only if owner = me"| D["Chunk DONE"]
```

**3 points to say:**

1. Work backwards from the provider's quota.
2. Fencing stops the old worker writing results.
3. A `UNIQUE` key stops duplicate effects.

## 1. Emailing 10 million users takes 2 days: where's the bottleneck?

Like handing out flyers: each person takes an area and writes their name on a board with an expiry time. If they're not done by then, someone else takes the area.

- 2 days / 10 million ≈ 17 ms per email: mostly **waiting on the network**, so parallelism is right.
- The real limit is the **provider's quota**: at 1,000 emails/s it takes nearly 3 hours.

## 2. How does a worker claim a chunk?

```sql
UPDATE chunk SET status = 'RUNNING', owner = :me, lease_until = now() + interval '5 min'
WHERE id = (SELECT id FROM chunk WHERE status = 'PENDING'
              OR (status = 'RUNNING' AND lease_until < now())
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id;
```

`SKIP LOCKED` lets each worker skip chunks someone else has locked, so nobody waits.

## 3. A 6-minute GC pause with a 5-minute lease?

An expired lease **cannot stop** the old worker; it wakes up and carries on.

- **Fencing**: `UPDATE chunk SET status = 'DONE' WHERE id = ? AND owner = ?`; the old worker's write fails.
- **Heartbeat**: renew the lease periodically.
- Fencing cannot take back sent emails: a `UNIQUE (campaign_id, user_id)` table blocks the second send.

## Follow-up questions

- **Why not Kafka?** You can: one message per chunk, consumer groups replace leases; you still need dedup.
- **What if a chunk keeps failing?** After N tries mark it `FAILED` for a human, don't retry forever.
- **Trap:** "A Redis lock with a TTL guarantees one worker." A pause longer than the TTL breaks that; you need fencing.
