---
title: "How do you run scheduled jobs across many instances: Quartz cluster, ShedLock or Kubernetes CronJob?"
level: mid
access: pro
order: 610
subtopic: distributed-jobs
tags: [scheduling, quartz, shedlock, distributed-lock]
posts: [lap-lich-job-phan-tan-quartz-cluster, thanh-toan-ipn-muon-va-doi-soat, cron-job]
related: [distributed-batch-job-lease-fencing, idempotency-distributed-systems, payment-reconciliation-late-ipn]
quiz:
  question: "A report job uses ShedLock with `lockAtMostFor = 5m`, but one day it takes 12 minutes. What can happen?"
  options:
    - "The lock expires after 5 minutes and another instance runs the same job"
    - "By default ShedLock extends the lock until the job ends"
    - "ShedLock kills the job mid-run at exactly the 5-minute mark"
    - "Every instance runs it, because ShedLock only locks inside one JVM"
  answer: 0
  why: "`lockAtMostFor` must exceed the longest run; once it passes, the lock is released even though the job is not done. ShedLock does not stop the running job, so two runs overlap and the job must be idempotent."
  wrong:
    - "ShedLock does not extend by default. The lock expires at `lockAtMostFor` even while the job is still running."
    - "ShedLock only holds and releases a lock. It interrupts no thread, so the job runs on for the full 12 minutes."
    - "The lock lives in shared storage such as a DB table or Redis, so it holds across all instances, not one JVM."
---

## Short answer

Plain `@Scheduled` runs on **every instance**, so the job runs N times. Fixed jobs use **ShedLock**, dynamic schedules use **Quartz cluster**; whichever you pick, the job **must still be idempotent**.

```mermaid
flowchart TD
  A["@Scheduled: runs N times"] --> B["What kind of job?"]
  B -->|"fixed schedule"| S["ShedLock: one lock table"]
  B -->|"dynamic, catch-up"| Q["Quartz cluster"]
  B -->|"separate process"| K["Kubernetes CronJob"]
```

**3 points to say:**

1. `lockAtMostFor` above the longest run.
2. Quartz cluster locks via a DB table.
3. Jobs must still be idempotent.

## 1. How do you use ShedLock?

Like a meeting room with a sign "in use until 10:00": whoever hangs the sign first gets in. Once the time on the sign passes, someone else may enter, even if the old meeting isn't over.

```java
@Scheduled(cron = "0 */5 * * * *")
@SchedulerLock(name = "queryPendingPayments", lockAtMostFor = "15m", lockAtLeastFor = "30s")
public void queryPendingPayments() { ... }
```

`lockAtMostFor` must be **longer than the longest run**. When it expires the lock is released even if the job isn't done, and ShedLock **does not stop** the running job: two runs overlap.

## 2. How do the three options compare?

| | ShedLock | Quartz cluster | K8s CronJob |
|---|---|---|---|
| Fits | Fixed jobs | Dynamic schedules, catch-up on misfire | Independent processes |
| Cost | One table | 11 tables, DB locks | A new pod each run |

## 3. How does Quartz cluster avoid duplicate runs?

- All nodes share the `QRTZ_*` tables and claim triggers with `SELECT … FOR UPDATE` on `QRTZ_LOCKS`.
- It needs `isClustered=true`, distinct `instanceId`s and **synchronized clocks**.
- When a run is missed by more than `misfireThreshold` (default 60 s), you choose: catch up once or skip.

## Follow-up questions

- **Need to split work over nodes?** ShedLock and Quartz only ensure one runner; for parallelism split into chunks + `FOR UPDATE SKIP LOCKED`.
- **Daily reconciliation missed a few times?** Compute missing periods from the data, don't rely on misfire.
- **Trap:** "With ShedLock we don't need idempotency." Lock expiry, GC pauses or dead nodes can still cause double runs.
