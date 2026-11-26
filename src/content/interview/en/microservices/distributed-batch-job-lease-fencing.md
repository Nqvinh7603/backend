---
title: "How do you design a job that processes millions of records across many workers, and what if a lease expires mid-way?"
level: senior
access: pro
order: 200
tags: [batch, lease, fencing, scheduling]
posts: [lap-lich-job-phan-tan-quartz-cluster]
related: [distributed-scheduled-jobs-quartz-shedlock, idempotency-distributed-systems]
---

## Short answer

Split it into a planning job that runs on one node and divides the work into chunks, and many workers that claim chunks with a lease (`FOR UPDATE SKIP LOCKED`). Each unit of work is idempotent via a business key in a `UNIQUE` table. When a worker's GC pause outlasts the lease and another worker has reclaimed the chunk, both are working: block writes with fencing (only the current lease owner may write) and block duplicate effects with per-task idempotency.

## Deep dive

### Example: emailing 10 million users takes 2 days

2 days / 10 million ≈ 17 ms per email sequentially: the bottleneck is network waiting, so parallelising is right. But the real ceiling is the email provider's quota: 1,000 emails/s is almost 3 hours; going faster means a bigger plan or several providers.

```sql
UPDATE chunk SET owner = :me, lease_until = now() + interval '5 min', attempts = attempts + 1
WHERE id = (SELECT id FROM chunk WHERE status = 'PENDING'
              OR (status = 'RUNNING' AND lease_until < now())
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id, from_user_id, to_user_id;
```

Chunks track status, attempts and last error; after N failures they go `FAILED` for a human to look at, not retried forever.

### A 6-minute GC pause with a 5-minute lease

The old worker wakes up and keeps sending while the new one sends too → possible duplicates.
- **Fencing**: `UPDATE chunk SET status='DONE' WHERE id = ? AND owner = ?` (or a monotonically increasing fencing token), so the old worker can't record results.
- **Heartbeat**: extend the lease periodically and check you still own it before each small batch.
- Fencing can't undo work already done, so every email has a `campaign_id + user_id` key in a `UNIQUE` table: the second send is stopped there.

This is the same limitation every TTL-based distributed lock has.

## Tips & follow-ups

- Follow-up: "Why not Kafka?" → fine: publish each chunk as a message and let the consumer group replace leases; you still need idempotency.
- Senior angle: work backwards from external rate limits before optimising code.
- Expose progress (chunks DONE/total), throughput and error-rate metrics; support pausing/resuming a campaign.
- **Common misconception:** a Redis lock with a TTL guarantees a single worker. A pause longer than the TTL breaks that; you need fencing tokens.
