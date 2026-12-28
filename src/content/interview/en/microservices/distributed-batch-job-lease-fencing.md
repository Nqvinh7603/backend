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

A planner splits the work into chunks, and workers claim them with a lease, a right to hold a chunk for a limited time. If a worker wakes up after its lease expired, fencing blocks its write and a `UNIQUE` key blocks duplicate sends.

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

## 1. Sizing workers by the provider's quota

Say a job takes 2 days to send 10 million emails, which is about 17 ms per email. Most of that is waiting on the network, so sending in parallel helps a lot.

Before adding workers, ask for the provider's quota. At 1,000 emails/s the best you can do is 10,000 seconds, nearly 3 hours. Workers beyond that point only collect rate-limit errors.

## 2. Claiming a chunk with one `UPDATE`

```sql
UPDATE chunk SET status = 'RUNNING', owner = :me, lease_until = now() + interval '5 min'
WHERE id = (SELECT id FROM chunk WHERE status = 'PENDING'
              OR (status = 'RUNNING' AND lease_until < now())
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id;
```

This takes a chunk nobody has started, or one whose lease ran out. When two workers run it together, `SKIP LOCKED` makes the second one pass over the locked row and take the next chunk without waiting.

## 3. Fencing blocks a worker whose lease expired

The lease lasts 5 minutes, but worker A hits a 6-minute GC pause and B re-claims the chunk. A wakes up with no idea it lost the lease and carries on. It has to be stopped at the write: `UPDATE chunk SET status = 'DONE' WHERE id = ? AND owner = ?`. By now `owner` is B, so A's statement changes 0 rows. That is fencing.

A healthy worker renews its lease regularly (a heartbeat) so a long chunk isn't taken away.

Fencing can't take back an email already sent. Before each send, insert a row into a table with `UNIQUE (campaign_id, user_id)`; if it is a duplicate, skip that user.

## Follow-up questions

- **Why not Kafka?** You can. Each chunk becomes a message and the consumer group replaces the lease, but you still need dedup.
- **What if a chunk keeps failing?** After N attempts, mark it `FAILED` for a human to look at.
- **Trap:** Rely on a Redis lock with a TTL, and a single pause longer than the TTL gives you two workers writing. You still need fencing.
