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
---

## Short answer

Plain `@Scheduled` runs on **every instance**, so the job runs N times. Use **ShedLock** for fixed jobs, a **Quartz cluster** for dynamic schedules and catch-up runs, and a **Kubernetes CronJob** for standalone processes; whichever you pick, the job **must still be idempotent**.

```mermaid
flowchart TD
  A["@Scheduled: runs N times"] --> B["What kind of job?"]
  B -->|"fixed schedule"| S["ShedLock: one lock table"]
  B -->|"dynamic, catch-up runs"| Q["Quartz cluster"]
  B -->|"separate process"| K["Kubernetes CronJob"]
```

**3 points to say:**

1. **ShedLock**: `lockAtMostFor` must be **longer than the longest run**, or the lock expires and another instance runs on top.
2. A **Quartz cluster** coordinates via `SELECT … FOR UPDATE` on `QRTZ_LOCKS`; it needs `isClustered=true` and **synchronized clocks**.
3. Lock expiry, GC pauses or a dead node can still cause a double run: the job **must be idempotent**.

## 1. How do the three options compare?

| | ShedLock | Quartz cluster | K8s CronJob |
|---|---|---|---|
| Fits | Fixed jobs, one instance | Dynamic schedules, catch-up, scheduling API | Separate processes |
| Cost | One table | 11 tables, DB locks | A new pod each run, slow JVM startup |
| Misfire | No | Yes | `startingDeadlineSeconds` |

```java
@Scheduled(cron = "0 */5 * * * *")
@SchedulerLock(name = "queryPendingPayments", lockAtMostFor = "4m", lockAtLeastFor = "30s")
public void queryPendingPayments() { ... }
```

`lockAtMostFor` must be **longer than the longest run**, or the lock expires and another instance overlaps.

## 2. What are Quartz's concepts?

- **`Job`**: the class with the code; Quartz creates **a new instance per run**, so state between runs lives in `JobDataMap` or a business table.
- **`JobDetail`**: one registration of a Job with a name and data (e.g. one per merchant).
- **`Trigger`**: the schedule; one JobDetail can have several triggers.

## 3. How does a Quartz cluster avoid duplicate runs?

- All nodes share the `QRTZ_*` tables.
- To take due triggers, a node grabs the `TRIGGER_ACCESS` row in `QRTZ_LOCKS` with **`SELECT … FOR UPDATE`**, marks the triggers acquired, then releases.
- Requirements: `isClustered=true`, distinct `instanceId`s, **synchronised clocks**, no non-clustered instance pointing at the same tables.
- A node dies: another detects it via check-in and reruns jobs with `requestsRecovery`.

## 4. `@DisallowConcurrentExecution` and misfires?

- `@DisallowConcurrentExecution` prevents overlapping runs of **the same `JobKey`** (across nodes); two JobDetails of the same class still run in parallel.
- **Misfire**: a run missed by more than `misfireThreshold` (default **60 seconds**); pick an instruction per business need: fire once now, skip, or fire all missed.

## Follow-up questions

- **Need to spread work across nodes?** ShedLock/Quartz only guarantee one runner; for parallelism use chunks + `FOR UPDATE SKIP LOCKED`.
- **A periodic job (daily reconciliation) missed several runs?** Compute the missing periods from the data, don't rely on misfire catch-up counts.
- **Trap:** "With ShedLock you don't need idempotency." Lock expiry, GC pauses or a dead node can still cause two runs.

::::deep[Why Quartz creates a new Job per run]
A fresh instance per run means runs **don't share state through fields**: with a shared object, overlapping runs (or a later run reading leftover values from an earlier one) cause subtle bugs. State that must survive between runs goes into `JobDataMap` (with `@PersistJobDataAfterExecution` if you want it saved back) or, better, into a business table with transactions and audit.
::::
