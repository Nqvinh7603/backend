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

A job that emails 10 million people runs on one pod. Each email takes 17 ms, which adds up to almost two days. The team turns on a Quartz cluster, goes up to 8 pods, and expects six hours. It still takes two days. The other seven pods do nothing.

The configuration is correct. Quartz clustering was simply built for a different job.

## When it is time, one machine runs

Every pod has its own scheduler, and at 2 a.m. all 8 of them want to run. Quartz makes them share the `QRTZ_*` tables in the database. Whichever pod locks the `TRIGGER_ACCESS` row in `QRTZ_LOCKS` (with `SELECT … FOR UPDATE`) gets that run, and the others arrive later and see that it has been taken.

The pods also check in regularly to say they are alive. If a pod goes silent for too long while running a job, it is considered dead, and a job declared with `requestRecovery()` is rerun by another pod from the beginning. From the beginning, so work already done may be done again. If the machines' clocks disagree, a job that is still running can even be rerun, so make sure NTP is on everywhere.

So the cluster gives you two things: no duplicate runs when all is well, and a replacement when a machine dies. If you only need the first, `@Scheduled` with ShedLock is much lighter; see [the cron job post](https://steelreed.com/en/posts/cron-job/). Quartz earns its keep when schedules are created at runtime, for example when each customer picks the hour for their report, or when you need explicit control over catch-up runs.

## Cutting ten million into a thousand pieces

For 8 pods to work together, there has to be something to share out. The Quartz job now only makes the plan: it cuts the users by `user_id` range, 10,000 to a piece, writes 1,000 rows into a `job_chunk` table, and ends within seconds. Workers on every pod go to that table and take pieces to work on.

```mermaid
flowchart LR
  T["Trigger"] --> S["Scheduler on each node"]
  S -->|"FOR UPDATE on QRTZ_LOCKS"| DB[("Shared QRTZ_* tables")]
  S --> J["Planner job: 1 node"]
  J --> C[("job_chunk")]
  W["Workers on every node"] -->|"SKIP LOCKED + lease"| C
```

Two workers must not take the same piece, and if a worker dies halfway its piece has to come back. One SQL statement handles both:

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

`SKIP LOCKED` makes the second worker pass over a row that is being held and take the next one without waiting. `lease_until` is how long a piece may be kept: if it isn't finished after 5 minutes, someone else may take it. 10,000 emails at 17 ms each is about 3 minutes, so 5 is comfortable; for longer work, the worker has to extend the lease as it goes.

Cut by id range, and avoid `LIMIT 10000 OFFSET ?`. `OFFSET` gets slower the further you go, and if a user is deleted along the way the pages shift, so some people get two emails and some get none.

## When more machines stop helping

Eight pods with one thread each bring it down to about six hours. To go faster, add threads until you reach the email provider's limit. If they allow 1,000 emails a second, the best you can do is almost 3 hours. More machines no longer help, and you need one rate limiter shared by all the workers.

## What a job remembers between runs

Each time a job is due, Quartz creates a new job object. Store "synced up to order number N" in a field and the next run finds it empty. What has to be remembered goes into the `JobDataMap`:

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

The two annotations come as a pair. `@PersistJobDataAfterExecution` saves the map after the run, and `@DisallowConcurrentExecution` stops the next run from starting before the last one is done. Without the second, two overlapping runs overwrite each other's marker.

## Down for three hours, with a job every 5 minutes

You start the app again at 4 a.m. and 36 runs have been missed. Anything more than 60 seconds late is what Quartz calls a misfire, and it asks what you want. For cron schedules the default is one catch-up run (`FIRE_ONCE_NOW`), which suits syncing and cleaning up, because one run collects everything outstanding. `DO_NOTHING` skips them and waits for the next, which suits things that are awkward when late. `IGNORE_MISFIRE_POLICY` runs all 36, and I have hardly ever seen a case that needs it.

The safer way is not to let the job depend on the number of runs. Have it read from the data how far it has got, and then do what is missing.

## Exercises

### Exercise 1: A worker comes back after six minutes

The AI wrote the end of the worker like this, noting "marks it DONE when finished". Worker A takes piece number 7, gets halfway through sending, and stalls for 6 minutes in a long GC pause. What happens next, and what do you change?

```sql
UPDATE job_chunk SET status = 'DONE' WHERE id = :id;
```

::::deep[Solution to Exercise 1]
At minute 5, A's lease runs out and worker B takes piece 7. At minute 6, A wakes up, doesn't know it has lost the piece, sends the rest and marks it `DONE`. If B dies right after that, nobody redoes the piece, because it is already `DONE`.

Only the current holder may mark it finished:

```sql
UPDATE job_chunk SET status = 'DONE' WHERE id = :id AND owner = :worker AND status = 'RUNNING';
```

If it changes 0 rows, A knows it has lost the piece and stops. Keeping a former holder out like this is called fencing.

This statement can't call back emails that were already sent. A and B both sent to some of the same people, so before sending, insert `campaign_id + user_id` into a table with a unique key and only send if the insert worked. This accepts losing one email if the worker dies right after the insert, which for a marketing email is still better than sending it twice. Test: run 8 workers, kill one that is holding a piece, then check that every piece is `DONE` and nobody has two rows.
::::

### Exercise 2: Choose how to catch up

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
