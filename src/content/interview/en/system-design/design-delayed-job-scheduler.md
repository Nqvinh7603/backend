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

Jobs live in a table indexed by `run_at`. Every second a poller takes due jobs, records a time-limited claim (a lease) and pushes them to a queue for the workers.

```mermaid
flowchart TD
  A["API: create job, run_at"] --> T["Job table, run_at index"]
  P["Poller every second"] --> T
  P -->|"SKIP LOCKED, lease"| Q["Execution queue"]
  Q --> W["Worker runs, marks DONE"]
```

**3 points to say:**

1. `SKIP LOCKED`: pollers never fight over the same job.
2. A job with an expired lease is taken again.
3. Delivery is at-least-once, so jobs must be idempotent.

## 1. 115 jobs/s on average, 10 times that at 8 a.m.

10 million reminders over 86,400 seconds is about 115 jobs per second. Many people pick 8 a.m., so assuming a 10× peak, the system has to handle about 1,150 per second.

If a single instance scans the table with `@Scheduled`, nobody gets reminded once that instance dies. Turn it on everywhere without locking rows and two machines read the same job, so the user gets two messages. So run many pollers in parallel and let the database divide the rows among them.

## 2. Taking jobs with `SKIP LOCKED` and a 5-minute lease

```sql
-- in one transaction
SELECT id FROM job WHERE status = 'PENDING' AND run_at <= now()
ORDER BY run_at LIMIT 500 FOR UPDATE SKIP LOCKED;
UPDATE job SET status = 'RUNNING', lease_until = now() + interval '5 minutes'
WHERE id = ANY(:ids);

-- run periodically: put jobs with an expired lease back in line
UPDATE job SET status = 'PENDING'
WHERE status = 'RUNNING' AND lease_until < now();
```

The `SELECT` skips rows another poller has locked, so it never waits. The last statement rescues jobs whose worker died, as well as jobs that changed status but never reached the queue.

## 3. Partitioning by day once the job table grows

The table gains 10 million rows a day, so partition it by the day of `run_at` and drop old partitions whole. If scanning every second is still too heavy, load the next few minutes of jobs into a Redis sorted set scored by run time and read them with `ZRANGE ... BYSCORE`.

When a user reschedules, update `run_at` with a condition on `version` and `status = 'PENDING'`, so a running job is left alone.

## Follow-up questions

- **What if a GC pause outlasts the lease?** Two workers may hold the same job. Use a fencing token; see [leases and fencing](https://steelreed.com/en/interview/microservices/distributed-batch-job-lease-fencing/).
- **How late is acceptable?** A few seconds is fine for a reminder. OTPs must go out at once, so they don't take this path.
- **Trap:** Planning to let Kafka do the scheduling gets you stuck, because Kafka has no delivery time per message. You still need a scheduling layer in front of it.
