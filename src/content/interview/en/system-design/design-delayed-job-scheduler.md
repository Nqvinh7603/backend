---
status: hidden
title: "Design a delayed job service for 10 million reminders a day, with no lost jobs and no duplicate runs?"
level: senior
access: pro
order: 660
subtopic: deep-designs
tags: [scheduler, delayed-job, lease, at-least-once, skip-locked]
posts: [thiet-ke-he-thong-thong-bao]
related: [distributed-scheduled-jobs-quartz-shedlock, distributed-batch-job-lease-fencing, design-notification-system]
quiz:
  question: "A worker takes a due job, sets it to `RUNNING`, then dies. Which design guarantees the job still runs?"
  options:
    - "`RUNNING` carries an expiring lease; once expired another worker takes it"
    - "Delete the job from the table as soon as it is taken, to avoid duplicates"
    - "Use `@Scheduled` on every instance to scan the table"
    - "Add more workers so other jobs make up for it"
  answer: 0
  why: "A lease gives at-least-once: if the worker dies, the job is picked up again after expiry. Deleting on take is at-most-once, so a dead worker loses the job. Because it may rerun, the job must be idempotent."
  wrong:
    - "Deleting on pickup is at-most-once: if the worker dies after the delete, the job is gone for good."
    - "`@Scheduled` only decides when to scan. The job left in `RUNNING` by the dead worker stays stuck; no instance picks it up."
    - "More workers run other jobs faster; the one stuck in `RUNNING` is still never touched."
---

## Short answer

Store jobs in a **table indexed by `run_at`**; a poller takes due jobs with **`SKIP LOCKED`**, sets a **lease** (a time-limited claim) and pushes them to a queue. Jobs must be **idempotent**.

```mermaid
flowchart TD
  A["API: create job, run_at"] --> T["Job table, run_at index"]
  P["Poller every second"] --> T
  P -->|"SKIP LOCKED, lease"| Q["Execution queue"]
  Q --> W["Worker runs, marks DONE"]
```

**3 points to say:**

1. SKIP LOCKED: pollers don't fight over rows.
2. An expired lease is retaken: no lost jobs.
3. At-least-once, so jobs are idempotent.

## 1. Why not a `@Scheduled` table scan?

Like a reminder box with a slot per day: each morning you open only today's slot. 10 million jobs a day ≈ 115 jobs/s, with an 8 a.m. peak 10× higher. `@Scheduled` on every instance runs jobs twice; on one instance, its crash stops everything.

## 2. How are jobs taken?

```sql
SELECT id FROM job WHERE status = 'PENDING' AND run_at <= now()
ORDER BY run_at LIMIT 500 FOR UPDATE SKIP LOCKED;
-- then UPDATE status = 'RUNNING', lease_until = now() + 5 minutes
```

## 3. At larger scale?

| Problem | How |
| --- | --- |
| Table too large | partition by day, drop old partitions |
| Jobs due soon | Redis sorted set by run time, read with `ZRANGEBYSCORE` |
| Cancel, reschedule | update `run_at` conditionally on `version` |

## Follow-up questions

- **GC pause longer than the lease?** Use a fencing token; see [leases and fencing](https://steelreed.com/en/interview/microservices/distributed-batch-job-lease-fencing/).
- **How late is acceptable?** A reminder a few seconds late is fine; OTPs don't take this path.
- **Trap:** "Kafka has delays built in." Kafka can't schedule single messages; you need a scheduling layer.
