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

`@Scheduled` runs on every instance, so three pods mean three runs. Add ShedLock for fixed schedules and use Quartz cluster for dynamic ones. Either way the job must be idempotent, meaning a second run does no harm.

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

## 1. ShedLock lets only one pod run the job

A job checks pending payments every 5 minutes. Scale to three pods and at 10:05 all three query the payment gateway. With ShedLock the pods compete for one row in a lock table: the winner runs, the other two skip that round.

```java
@Scheduled(cron = "0 */5 * * * *")
@SchedulerLock(name = "queryPendingPayments", lockAtMostFor = "15m", lockAtLeastFor = "30s")
public void queryPendingPayments() { ... }
```

`lockAtLeastFor` holds the lock for at least 30 seconds, in case the pods' clocks are slightly apart.

## 2. `lockAtMostFor` must outlast the job

Say the lock is set to 5 minutes and the job takes 12. From minute 5 the lock is gone. At the next scheduled time another pod gets it and runs on top of the first. ShedLock doesn't stop the old run, and by default it doesn't extend the lock either. So set `lockAtMostFor` well above your longest run.

## 3. When to use Quartz or a Kubernetes CronJob

Try ShedLock first, since it costs a single table. Move to Quartz when users define their own schedules, or when a missed run must be made up.

In return you maintain 11 `QRTZ_*` tables. Nodes claim triggers with `SELECT … FOR UPDATE` on `QRTZ_LOCKS`, and you need `isClustered=true`, distinct `instanceId`s and synchronized clocks. When a run is late by more than `misfireThreshold` (60 seconds by default), your config decides whether it catches up or skips.

A Kubernetes CronJob suits work that lives apart from the app, with a new pod for each run.

## Follow-up questions

- **Want many nodes on one big job?** Split it into chunks and claim them with `FOR UPDATE SKIP LOCKED`. ShedLock only allows one runner.
- **Daily reconciliation missed a few days?** Work out the missing days from the data; don't count on misfire handling.
- **Trap:** Skip idempotency because you have ShedLock, and one expired lock or long GC pause processes the same data twice.
