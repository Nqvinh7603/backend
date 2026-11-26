---
title: "How do you run scheduled jobs across many instances: Quartz cluster, ShedLock or Kubernetes CronJob?"
level: mid
access: pro
order: 160
tags: [scheduling, quartz, shedlock, distributed-lock]
posts: [lap-lich-job-phan-tan-quartz-cluster, thanh-toan-ipn-muon-va-doi-soat, cron-job]
related: [distributed-batch-job-lease-fencing, idempotency-distributed-systems, payment-reconciliation-late-ipn]
---

## Short answer

Plain `@Scheduled` runs on every instance, so the job runs N times. ShedLock uses a lock table so a fixed job runs on one instance only; Quartz cluster adds dynamic schedules, misfire handling and catch-up, coordinating through row locks in the DB; a Kubernetes CronJob fits jobs that are standalone processes that exit when done. Whatever you pick, the job must still be idempotent, because a node failure can make it run again.

## Deep dive

### Quartz: Job, JobDetail, Trigger

- `Job`: the class with the code; Quartz creates a new instance per run so runs don't share state through fields. State between runs goes in the `JobDataMap` or the business DB.
- `JobDetail`: a registration of a Job with a name and data (one per merchant, say).
- `Trigger`: the schedule; one JobDetail can have several triggers.

### How a Quartz cluster avoids double runs

All nodes share the `QRTZ_*` tables. To acquire due triggers a node must grab the `TRIGGER_ACCESS` row in `QRTZ_LOCKS` via `SELECT … FOR UPDATE`, mark the triggers as acquired, then release. Requirements: `isClustered=true`, distinct `instanceId`s, synced clocks, no non-clustered instance pointing at the same tables. When a node dies, others notice via check-ins and rerun jobs with `requestsRecovery`.

`@DisallowConcurrentExecution` forbids overlapping runs of the same `JobKey` (enforced across nodes); two JobDetails of the same class still run in parallel. **Misfire**: a trigger missed its time by more than `misfireThreshold` (default 60 seconds); pick the instruction per business need (fire once now, skip, fire all missed).

### Comparison

| | ShedLock | Quartz cluster | K8s CronJob |
|---|---|---|---|
| Fits | Fixed job, one instance | Dynamic schedules, catch-up, reschedule API | Standalone process |
| Cost | One table | 11 tables, DB lock | New pod per run, slow JVM startup |
| Misfire | No | Yes | `startingDeadlineSeconds` |

```java
@Scheduled(cron = "0 */5 * * * *")
@SchedulerLock(name = "queryPendingPayments", lockAtMostFor = "4m", lockAtLeastFor = "30s")
public void queryPendingPayments() { ... }
```

## Tips & follow-ups

- Follow-up: "What if the job must spread work across nodes?" → ShedLock/Quartz only ensure one place runs it; for parallelism use chunks + `FOR UPDATE SKIP LOCKED`.
- `lockAtMostFor` must exceed the longest run, otherwise the lock expires and another instance overlaps.
- Senior angle: periodic work (daily reconciliation) should compute missing periods from data, not rely on how many misfires get replayed.
- **Common misconception:** with ShedLock you don't need idempotency. Lock expiry, GC pauses or node failures can still cause a second run.
