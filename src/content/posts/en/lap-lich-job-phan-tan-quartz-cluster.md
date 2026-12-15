---
title: "Distributed job scheduling: Quartz clustering, misfires and splitting big jobs across workers"
description: "Quartz's Job, JobDetail, Trigger and JobStore model, @DisallowConcurrentExecution and @PersistJobDataAfterExecution, how a Quartz cluster uses the JDBC JobStore and the QRTZ_LOCKS row lock, misfires and catch-up runs, Spring Boot configuration, and how to turn a two-day job emailing 10 million users into leased chunks processed in parallel."
date: 2026-11-19
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [quartz, job-scheduling, distributed-systems, batch, spring-boot]
---

:::summary
```mermaid
flowchart LR
  T["Trigger"] --> S["Scheduler on each node"]
  S -->|"FOR UPDATE on QRTZ_LOCKS"| DB[("Shared QRTZ_* tables")]
  S --> J["Planner job: 1 node"]
  J --> C[("job_chunk")]
  W["Workers on every node"] -->|"SKIP LOCKED + lease"| C
```

- Quartz separates **work** (Job, JobDetail) from **schedule** (Trigger), stored in a JobStore; each run is a new Job instance.
- Cluster: a row lock on `QRTZ_LOCKS` makes each firing run on **one** node; if a node dies, another reruns the job.
- Misfire: late by more than `misfireThreshold` (60 seconds) means fire once, skip, or fire every missed run.
- A cluster does **not** split one job across nodes: split big jobs into chunks that workers claim with leases.
- Node clocks must be in sync (NTP), or triggers fire at the wrong time or twice.

**Read on if:** `@Scheduled` plus ShedLock isn't enough anymore: you need dynamic schedules, catch-up runs, or a job too big for one machine.
:::

::::sheet
### The Quartz model
Quartz separates **work** (Job, JobDetail) from **schedule** (Trigger). Every run gets a new Job instance, so state lives in the **JobDataMap**, not in fields.

| Component | Role |
| --- | --- |
| `Job` | Business code, `execute(...)` |
| `JobDetail` | Job + `JobKey` + JobDataMap |
| `Trigger` | Schedule: cron, simple, time zone |
| `JobStore` | RAM, or `QRTZ_*` tables for clusters |

### Two annotations interviewers ask about
`@DisallowConcurrentExecution` blocks overlapping runs **per JobKey**, not per class. If you persist the JobDataMap you almost always need it too.

```java
@DisallowConcurrentExecution  // per JobKey
@PersistJobDataAfterExecution // saves JobDataMap
public class SyncOrdersJob extends QuartzJobBean {
  // beans injected via SpringBeanJobFactory
  protected void executeInternal(
      JobExecutionContext ctx) { ... }
}
```

### How a Quartz cluster works
There's no master. All nodes share the `QRTZ_*` tables and race for the `TRIGGER_ACCESS` **row lock**; the fastest node runs it, so each firing runs on **one** node.

```mermaid
flowchart TD
  A["Node A"] --> L["SELECT ... FOR UPDATE on QRTZ_LOCKS"]
  B["Node B"] --> L
  L -->|"A wins"| F["Writes QRTZ_FIRED_TRIGGERS, runs job"]
  L -->|"B waits for the lock"| W["No longer sees that trigger"]
  F -.->|"A dies, misses check-in"| R["Another node reruns the job"]
```

### Misfires: missing the slot
A trigger late by more than **`misfireThreshold`** (60 seconds) gets its misfire instruction. App down 3 hours, job every 5 minutes: one catch-up run or 36.

| Instruction | Behaviour | Fits |
| --- | --- | --- |
| `FIRE_ONCE_NOW` | One catch-up run | Syncs, cleanups |
| `DO_NOTHING` | Skip, wait for next | "Good morning" messages |
| `IGNORE_MISFIRE_POLICY` | Run every missed one | Per-period work, idempotent |

### Big jobs: split into chunks
A Quartz cluster does **not** split one job across nodes. A planner job splits by `user_id` range; workers claim chunks with a **lease** and `SKIP LOCKED`.

```sql
UPDATE job_chunk
SET status = 'RUNNING', owner = :worker,
    lease_until = now() + interval '5 minutes'
WHERE id = (SELECT id FROM job_chunk
  WHERE status = 'PENDING'
     OR (status = 'RUNNING' AND lease_until < now())
  ORDER BY id LIMIT 1
  FOR UPDATE SKIP LOCKED)
RETURNING id, from_user_id, to_user_id;
```

### Choosing how to split
Whatever you pick, the scheduler only **triggers** the planner. 10 million emails with a 1,000 email/s quota still take nearly 3 hours.

- Chunk table + `SKIP LOCKED`: just the DB, progress in SQL
- One message per chunk: workers scale with queue depth
- Spring Batch partitioning: restart where it stopped, heavier
- One shared rate limiter for all workers

### Remember
- Clusters need the JDBC JobStore and `isClustered=true` on every node.
- Jobs must be idempotent: a dead node's job runs again.
- Chunk by id range, not `OFFSET`.
- Per-period jobs read the period to process from data.
### Interview points
- How does a cluster prevent double runs? → A `QRTZ_LOCKS` row lock via `SELECT ... FOR UPDATE`.
- What's a misfire? → Late past the threshold; catch up or skip.
- Emailing 10 million users takes 2 days? → Chunks, leased workers, an idempotency key per email.
### Common mistakes
- Clock skew between nodes: triggers fire at the wrong time, jobs run twice.
- A non-clustered instance pointing at the same `QRTZ_*` tables.
- Marking a chunk done without checking `owner`, overwriting the new holder.
::::

::::lab
**Task:** Write the Quartz job that collects due MiniWallet installments (Phase 6, `bnpl-service`) at 00:05 Vietnam time; two runs at the same moment still debit each installment exactly once.

**Write yourself:** `CollectionService.collectDue`, the trigger, the two-runs test · **Agent may help with:** the `QuartzJobBean` skeleton, test data.

1. Declare a `JobDetail` and a `CronTrigger`, both named `collectDueInstallments`, cron `0 5 0 * * ?`, `inTimeZone(Asia/Ho_Chi_Minh)`; mark the job `@DisallowConcurrentExecution`.
2. Write `collectDue(today)`: load the `DUE` or `OVERDUE` installments with `due_date <= today`, one transaction per installment.
3. Debit the wallet with the fixed key `installment-{id}`: `INSERT INTO wallet_debit (idem_key, ...) ON CONFLICT DO NOTHING`, and only lower the balance when the row went in.
4. Mark it with `UPDATE installment SET status = 'PAID' WHERE id = ? AND status IN ('DUE', 'OVERDUE')`; only 1 updated row gives the credit back.
5. Not enough money: no debit; an installment already past its date becomes `OVERDUE` and is tried again the next day.
6. Buy 900,000 in 3 installments (wallet 1,000,000, limit 5,000,000), call `collectDue(2026-04-10)` from two threads at once, then a third time; print the balance, the `wallet_debit` row count and the installment states.

### What you should see
```text
next fire after 2026-11-28T00:00Z = 2026-11-29T00:05+07:00[Asia/Ho_Chi_Minh] (2026-11-28T17:05Z)
2 runs at once + 1 rerun for 2026-04-10: wallet 1000000 -> 700000, wallet_debit rows = 1
installments = [PAID, DUE, DUE], credit available = 4400000 of 5000000
wallet 100000, installment 300000 due 2026-06-05: 06-05 DUE, 06-06 OVERDUE, top up 500000, 06-07 PAID, wallet 300000
```

### Break it
Drop the key table from step 3 and the `AND status IN (...)` condition from step 4, and add `Thread.sleep(200)` between the `SELECT` and the debit so the two runs surely overlap. Rerun step 6: the wallet ends at 400000 and the credit is given back twice (4700000). `@DisallowConcurrentExecution` does not help when two non-clustered nodes (or a manual rerun) run the job, because it only guards one scheduler or one cluster.

### Questions the agent asks you
- A Quartz cluster already lets only one node run each fire: why do you still need the key and the conditional `UPDATE`?
- The server is down from 23:00 to 01:00: does the 00:05 run happen, and when?
- The wallet is another service: the debit succeeds, then the job crashes before marking `PAID`. What does the next run do?
::::

## 1. The problem

A job emailing 10 million users takes 2 days on one pod (17 ms per email). Turning on a Quartz cluster with 8 pods still takes 2 days: the cluster picks **one** node to run the job, it doesn't split the work.

## 2. Key idea

**Quartz** has four parts: **Job** (code), **JobDetail** (name + `JobDataMap`), **Trigger** (when to run), **JobStore** (where it's stored). Unlike `@Scheduled`, schedules are created at runtime and survive restarts. Each firing creates a new Job instance, so state lives in the `JobDataMap`, not in fields.

### 2.1 How does a cluster work?

There's no master. Every node uses the **JDBC JobStore** on the same database with `isClustered=true`. Whichever node grabs the `TRIGGER_ACCESS` row lock in `QRTZ_LOCKS` (`SELECT … FOR UPDATE`) takes the trigger. Nodes check in periodically; one silent too long is considered dead, and jobs with `requestsRecovery` are rerun by another node. So jobs must be **idempotent**.

A cluster is for **fault tolerance** and **no duplicate runs**, not load sharing.

### 2.2 What about missed runs?

The app is down for 3 hours, the job runs every 5 minutes:

| Misfire instruction (cron) | Behaviour | Fits |
| --- | --- | --- |
| `FIRE_ONCE_NOW` (default) | fires **1** catch-up run | syncs, cleanups |
| `DO_NOTHING` | skips missed runs, waits for the next | "good morning" messages |
| `IGNORE_MISFIRE_POLICY` | fires **36** catch-up runs | rarely right |

Period-based jobs should read **the period to process** from data ("last day computed"), not from the run time.

### 2.3 How do you split a big job?

The scheduler only fires a **planner job**. It splits by `user_id` range (10,000 users per chunk) into a `job_chunk` table. Workers on every node claim chunks with `FOR UPDATE SKIP LOCKED` plus a **lease** (`lease_until`). If a worker dies, the lease expires and the chunk is claimed again.

| Splitting | Use when | Don't use when |
| --- | --- | --- |
| Chunk table + `SKIP LOCKED` | you have a DB, want progress via SQL | millions of chunks, main DB already loaded |
| One message per chunk (SQS, Kafka) | workers scale with the queue | you need "stop the whole job", built-in progress |

## 3. In Java

```java
@DisallowConcurrentExecution          // per JobKey: runs never overlap, even across nodes
@PersistJobDataAfterExecution         // saves the JobDataMap after each run
public class SyncOrdersJob extends QuartzJobBean {
    private final OrderSyncService sync;
    SyncOrdersJob(OrderSyncService sync) { this.sync = sync; }

    @Override
    protected void executeInternal(JobExecutionContext ctx) {
        JobDataMap data = ctx.getJobDetail().getJobDataMap();
        long last = data.getLongValue("lastSyncedId");
        data.put("lastSyncedId", sync.syncAfter(last, 5_000));   // upsert by id: idempotent
    }
}
// JobBuilder.newJob(SyncOrdersJob.class).withIdentity("sync-orders").usingJobData("lastSyncedId", 0L).storeDurably().requestRecovery()
// cronSchedule("0 */5 * * * ?").withMisfireHandlingInstructionFireAndProceed()
// spring.quartz.job-store-type=jdbc, ...jobStore.isClustered=true, ...scheduler.instanceId=AUTO
```

Quartz cron has seconds first and uses `?` in one of the two day fields.

::::deep[SQL for claiming a leased chunk]
```sql
UPDATE job_chunk
SET status = 'RUNNING', owner = :worker, lease_until = now() + interval '5 minutes'
WHERE id = (
    SELECT id FROM job_chunk
    WHERE job_id = :job AND (status = 'PENDING' OR (status = 'RUNNING' AND lease_until < now()))
    ORDER BY id LIMIT 1
    FOR UPDATE SKIP LOCKED
)
RETURNING id, from_user_id, to_user_id;

-- Only the lease owner may mark it done
UPDATE job_chunk SET status = 'DONE' WHERE id = :id AND owner = :worker AND status = 'RUNNING';
```

The `owner = :worker` condition is **fencing**: a worker paused by a long GC, returning after losing its lease, can't overwrite. Emails it already sent can't be recalled, so each email stays idempotent on `campaign_id + user_id`. With a quota of 1,000 emails/s, 10 million emails still take nearly 3 hours: you need a shared rate limiter.
::::

## 4. Working with AI

**Delegate to AI:** Quartz JDBC configuration, `QRTZ_*` table migrations, chunk-claiming worker code.

**Check yourself:**

- [ ] Every instance pointing at the `QRTZ_*` tables has `isClustered=true`.
- [ ] Jobs keep no state in fields; `requestsRecovery` jobs can safely rerun.
- [ ] `@PersistJobDataAfterExecution` comes with `@DisallowConcurrentExecution`.
- [ ] Chunks split by id range, not `OFFSET`; `complete` checks `owner`.

## 5. Exercises

### Exercise 1: Review "now runs in parallel on 8 nodes"

AI writes in the PR: "enabled an 8-node Quartz cluster, the email job now runs in parallel, 8x faster". The job is a `QuartzJobBean` looping over `SELECT * FROM users LIMIT 10000 OFFSET ?`. What's wrong, and what do you propose?

::::deep[Solution to Exercise 1]
- Wrong: a cluster lets only **one** node take each firing, so it's still sequential, still 2 days.
- `OFFSET` slows down and skips or repeats rows when the table changes.
- Proposal: a planner job creates 1,000 chunks by `user_id` range; workers on every node claim with `SKIP LOCKED` + lease; sends are idempotent on `campaign_id + user_id`; a shared rate limiter follows the email provider's quota.
- Test: 8 workers, kill one while it holds a chunk; every chunk ends `DONE`, none completed twice.
::::

### Exercise 2: Pick a misfire instruction

The app is down from 01:00 to 04:00. Choose for: (a) order sync every 5 minutes, (b) the "morning newsletter" at 03:00, (c) daily interest at 02:00.

::::deep[Solution to Exercise 2]
- **(a)** `FIRE_ONCE_NOW`: one run at 04:00 picks up all orders since the last mark.
- **(b)** `DO_NOTHING`, or check inside the job: after 07:00, skip.
- **(c)** Don't rely on the number of catch-up runs. The job reads "last day interest was computed", computes each day up to yesterday, with a unique key `(account_id, date)`. Then `FIRE_ONCE_NOW` is enough.
::::

## Summary

- Job, JobDetail, Trigger, JobStore; state lives in the `JobDataMap`.
- The cluster uses the `QRTZ_LOCKS` lock: no duplicate runs, survives dead nodes, doesn't share load.
- Jobs must be idempotent; node clocks must be in sync.
- Misfires: choose by the job's nature, read the period to process from data.
- Big jobs: chunk them, claim with `SKIP LOCKED` + lease, fence on `owner`.

Further reading: [Cron jobs and @Scheduled](/en/posts/cron-job).

## Useful phrases for interviews

- "Quartz separates what runs from when it runs: jobs and triggers."
- "In a cluster, nodes compete for a row lock on QRTZ_LOCKS, so each firing runs on exactly one node."
- "Quartz clustering gives failover, not parallelism; it won't split a job across nodes."
- "The scheduler only triggers a planner; the real work is split into leased chunks."
- "We claim chunks with SELECT FOR UPDATE SKIP LOCKED, so workers never wait on each other."
- "For the misfire policy we fire once and let the job compute what it missed from data."
- "Clocks on every Quartz node have to be synced with NTP."
- "Fencing stops a stale worker from writing, but each side effect still has to be idempotent."

---

Self-compiled notes from official documentation and hands-on practice.
