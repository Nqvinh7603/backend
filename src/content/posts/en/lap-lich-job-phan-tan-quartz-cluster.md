---
title: "Distributed job scheduling: Quartz clustering, misfires and splitting big jobs across workers"
description: "A job that emails 10 million people takes two days, and still takes two days on an 8-pod Quartz cluster. This post explains what the cluster is really for, how to split one big job across machines, and what to do about runs that were missed."
date: 2026-11-19
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [quartz, job-scheduling, distributed-systems, batch, spring-boot]
---

:::summary
A Quartz cluster makes sure that only one machine runs the job each time it is due, and that another one reruns it if that machine dies. It doesn't split one job across machines; you do that yourself by cutting it into pieces and letting workers claim a piece for a limited time. However you split it, the job must survive being run twice.
:::

::::sheet
### Job, JobDetail, Trigger and JobStore in Quartz
Quartz separates the work (Job, JobDetail) from the schedule (Trigger). Every run gets a new Job instance, so keep state in the **JobDataMap**.

| Component | Role |
| --- | --- |
| `Job` | Business code, `execute(...)` |
| `JobDetail` | Job + `JobKey` + JobDataMap |
| `Trigger` | Schedule: cron, simple, time zone |
| `JobStore` | RAM, or `QRTZ_*` tables for clusters |

### @DisallowConcurrentExecution blocks overlapping runs
This annotation blocks overlapping runs of the same `JobKey`. A job with `@PersistJobDataAfterExecution` almost always needs it.

```java
@DisallowConcurrentExecution  // per JobKey
@PersistJobDataAfterExecution // saves JobDataMap
public class SyncOrdersJob extends QuartzJobBean {
  // beans injected via SpringBeanJobFactory
  protected void executeInternal(
      JobExecutionContext ctx) { ... }
}
```

### A Quartz cluster picks one node with a row lock
The nodes share the `QRTZ_*` tables and compete for the `TRIGGER_ACCESS` row lock. The winner runs the job, so each firing runs on one node.

```mermaid
flowchart TD
  A["Node A"] --> L["SELECT ... FOR UPDATE on QRTZ_LOCKS"]
  B["Node B"] --> L
  L -->|"A wins"| F["Writes QRTZ_FIRED_TRIGGERS, runs job"]
  L -->|"B waits for the lock"| W["No longer sees that trigger"]
  F -.->|"A dies, misses check-in"| R["Another node reruns the job"]
```

### Misfire instructions for missed runs
A trigger later than `misfireThreshold` (60 seconds by default) is a **misfire**. If the app is down for 3 hours, a 5-minute job misses 36 runs, and the misfire instruction decides how many to catch up.

| Instruction | Behaviour | Fits |
| --- | --- | --- |
| `FIRE_ONCE_NOW` | One catch-up run | Syncs, cleanups |
| `DO_NOTHING` | Skip, wait for next | "Good morning" messages |
| `IGNORE_MISFIRE_POLICY` | Run every missed one | Rarely needed, job must be idempotent |

### Split a big job into chunks with SKIP LOCKED
A Quartz cluster doesn't split jobs. A planner job splits the data by `user_id` range, then workers claim chunks with `SKIP LOCKED` and hold them for a limited time (**lease**).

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

### Chunk table, message queue or Spring Batch
The scheduler only triggers the planner job. With a limit of 1,000 emails/s, 10 million emails still take nearly 3 hours.

- A chunk table with `SKIP LOCKED` only needs the DB and shows progress in SQL
- A message queue lets you add workers as the queue grows
- Spring Batch partitioning can restart where it stopped but is heavier
- Every option needs one shared rate limiter

### Remember
- Clusters need the JDBC JobStore and `isClustered=true` on every node.
- Jobs must be idempotent, because `requestRecovery()` reruns them when a node dies.
- Chunk by id range, not `OFFSET`.
- Per-period jobs must read from the data which periods are missing.
### Interview points
- How does a cluster prevent double runs? → Nodes lock a row in `QRTZ_LOCKS` with `SELECT ... FOR UPDATE`.
- What's a misfire? → A run later than the threshold, either caught up or skipped.
- How do you speed up a 2-day email job? → Split it into chunks for many workers, with a unique key per email.
### Common mistakes
- Letting node clocks drift, so triggers fire at the wrong time or jobs run twice.
- Pointing a non-clustered instance at the same `QRTZ_*` tables.
- Marking a chunk done without checking `owner`, overwriting the current holder.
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

A job that emails 10 million people runs on one pod. Each email takes 17 ms, which adds up to almost two days. The team turns on a Quartz cluster, goes up to 8 pods, and expects six hours. It still takes two days. The other seven pods do nothing.

The configuration is correct. A Quartz cluster only picks one machine to run the job and lets another take over if it dies. It doesn't split one job across machines.

## A Quartz cluster runs each firing on one node

Every pod has its own scheduler, and at 2 a.m. all 8 of them want to run. Quartz makes them share the `QRTZ_*` tables in the database. Whichever pod locks the `TRIGGER_ACCESS` row in `QRTZ_LOCKS` (with `SELECT … FOR UPDATE`) gets that run, and the others arrive later and see that it has been taken.

The pods also check in regularly to say they are alive. If a pod goes silent for too long while running a job, it is considered dead, and a job declared with `requestRecovery()` is rerun by another pod from the beginning. Because it starts over, work already done may be done again. If the machines' clocks disagree, Quartz can even rerun a job that is still running, so make sure NTP is on everywhere.

So the cluster gives you two things: no duplicate runs while the nodes are working normally, and another node to take over when one dies. If you only need the first, `@Scheduled` with ShedLock is much lighter; see [the cron job post](https://steelreed.com/en/posts/cron-job/). Quartz is worth using when schedules are created at runtime, for example when each customer picks the hour for their report, or when you need explicit control over catch-up runs.

## Split a big job into chunks with SKIP LOCKED and a lease

For 8 pods to work together, the job has to be split into small pieces, called chunks. The Quartz job now only makes the plan: it cuts the users by `user_id` range, 10,000 to a piece, writes 1,000 rows into a `job_chunk` table, and ends within seconds. Workers on every pod go to that table and take pieces to work on.

```mermaid
flowchart LR
  T["Trigger"] --> S["Scheduler on each node"]
  S -->|"FOR UPDATE on QRTZ_LOCKS"| DB[("Shared QRTZ_* tables")]
  S --> J["Planner job: 1 node"]
  J --> C[("job_chunk")]
  W["Workers on every node"] -->|"SKIP LOCKED + lease"| C
```

Two workers must not take the same piece, and if a worker dies halfway its piece has to go to another worker. One SQL statement handles both:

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
```

`SKIP LOCKED` makes the second worker pass over a row that is being held and take the next one without waiting. `lease_until` is the time limit for holding a piece (the lease): if it isn't finished after 5 minutes, another worker may take it. 10,000 emails at 17 ms each is about 3 minutes, so 5 is comfortable; for longer work, the worker has to extend the lease as it goes.

Cut by id range, and avoid `LIMIT 10000 OFFSET ?`. `OFFSET` gets slower the further you go, and if a user is deleted along the way the later pages shift, so some people never get the email.

## A rate limiter for the email provider's limit

Eight pods with one thread each bring it down to about six hours. To go faster, add threads until you reach the email provider's limit. If they allow 1,000 emails a second, the best you can do is almost 3 hours. More machines no longer help, and you need one rate limiter shared by all the workers.

## Keep state between runs in the JobDataMap

Each time a job is due, Quartz creates a new job object. Store "synced up to order number N" in a field and the next run won't have the old value. Data that must be kept goes into the `JobDataMap`:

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

Use the two annotations together. `@PersistJobDataAfterExecution` saves the map after the run, and `@DisallowConcurrentExecution` stops the next run from starting before the last one is done. Without the second, two overlapping runs overwrite each other's marker.

## Misfire instructions decide how missed runs are caught up

The app goes down at 1 a.m. and comes back at 4 a.m., so a job that runs every 5 minutes has missed 36 runs. Quartz calls any run more than 60 seconds late a misfire, and handles it with the misfire instruction set on the trigger. For cron schedules the default is one catch-up run (`FIRE_ONCE_NOW`), which suits syncing and cleaning up, because one run handles everything outstanding. `DO_NOTHING` skips them and waits for the next, which suits work that has no value once it is late. `IGNORE_MISFIRE_POLICY` runs all 36, and I have hardly ever seen a case that needs it.

The safer way is not to let the job depend on the number of runs. Have it read from the data how far it has got, and then do what is missing.

## Exercises

### Exercise 1: A worker marks a chunk DONE after its lease expired

The AI wrote the end of the worker like this, noting "marks it DONE when finished". Worker A takes piece number 7, gets halfway through sending, and stalls for 6 minutes in a long GC pause. What happens next, and what do you change?

```sql
UPDATE job_chunk SET status = 'DONE' WHERE id = :id;
```

::::deep[Solution to Exercise 1]
At minute 5, A's lease runs out and worker B takes piece 7. At minute 6, A resumes, doesn't know it has lost the piece, sends the rest and marks it `DONE`. If B dies right after that, nobody redoes the piece, because it is already `DONE`.

Only the current holder may mark it finished:

```sql
UPDATE job_chunk SET status = 'DONE' WHERE id = :id AND owner = :worker AND status = 'RUNNING';
```

If it changes 0 rows, A knows it has lost the piece and stops. Keeping a former holder out like this is called fencing.

This statement can't call back emails that were already sent. A and B both sent to some of the same people, so before sending, insert `campaign_id + user_id` into a table with a unique key and only send if the insert worked. This accepts losing one email if the worker dies right after the insert, which for a marketing email is still better than sending it twice. Test: run 8 workers, kill one that is holding a piece, then check that every piece is `DONE` and nobody has two rows.
::::

### Exercise 2: Choose a misfire instruction for three jobs

The app is down from 1 a.m. to 4 a.m. Choose what to do for: (a) an order sync every 5 minutes, (b) a morning newsletter at 3 a.m., (c) daily interest at 2 a.m.

::::deep[Solution to Exercise 2]
(a) `FIRE_ONCE_NOW`. One run at 4 a.m. picks up every order since the last marker.

(b) An hour late, the newsletter should still go out; at noon it shouldn't. Quartz doesn't know that boundary, so let it catch up once and check inside the job: after 7 a.m., skip.

(c) Don't count on the number of catch-up runs. The job reads the last day for which interest was calculated, works through each missing day up to yesterday, and the interest table has a unique key on `(account_id, date)`. Then one night down or three nights down gives the right figures, and a single catch-up run is enough.
::::

## Useful phrases for interviews

- "Quartz separates what runs from when it runs: jobs and triggers."
- "In a cluster, nodes compete for a row lock on QRTZ_LOCKS, so each firing runs on exactly one node."
- "Quartz clustering gives failover, not parallelism; it won't split a job across nodes."
- "The scheduler only triggers a planner; the real work is split into leased chunks."
- "We claim chunks with SELECT FOR UPDATE SKIP LOCKED, so workers never wait on each other."
- "For the misfire policy we fire once and let the job compute what it missed from data."
- "Clocks on every Quartz node have to be synced with NTP."
- "Fencing stops a stale worker from writing, but each side effect still has to be idempotent."
