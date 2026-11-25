---
title: "Distributed job scheduling: Quartz clustering, misfires and splitting big jobs across workers"
description: "Quartz's Job, JobDetail, Trigger and JobStore model, @DisallowConcurrentExecution and @PersistJobDataAfterExecution, how a Quartz cluster uses the JDBC JobStore and the QRTZ_LOCKS row lock, misfires and catch-up runs, Spring Boot configuration, and how to turn a two-day job emailing 10 million users into leased chunks processed in parallel."
date: 2026-11-19
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [quartz, job-scheduling, distributed-systems, batch, spring-boot]
---

`@Scheduled` plus ShedLock is enough for "run one job a night on one pod". For dynamic schedules, catch-up runs after missed times, or a job too big for one machine, you need a real scheduler and a way to split work. Read [cron jobs and @Scheduled](/en/posts/cron-job) first, especially the part about running on several instances.

:::summary
- Quartz separates **work** (Job, JobDetail) from **schedule** (Trigger), kept in the JobStore; every run gets a **new instance**.
- State goes in the JobDataMap, not in Job fields.
- Cluster: the `QRTZ_LOCKS` row lock makes each firing run on **one** node; a dead node's `requestsRecovery` jobs re-run, so they must be idempotent.
- Misfire: late by more than `misfireThreshold` (default 60 seconds) means fire once now, do nothing, or fire all.
- A cluster does **not** split one job across nodes: chunk big jobs, workers claim them with a lease (`FOR UPDATE SKIP LOCKED`).
- Trap: clock skew between nodes; the cluster needs NTP, or triggers fire at the wrong time and nodes get declared dead.

**Picture it:** a hospital rota: the schedule is in one shared book, whoever arrives first signs for a shift; an operation too big for one surgeon gets split across several.
:::

**At a glance:**

```mermaid
flowchart LR
  T[Trigger: cron, simple] --> S[Scheduler on each node]
  S -->|"SELECT ... FOR UPDATE on QRTZ_LOCKS"| DB[(Shared QRTZ_* tables)]
  S --> J[Planner job on 1 node]
  J -->|split user_id ranges| C[(job_chunk table)]
  W1[Worker 1] -->|SKIP LOCKED + lease| C
  W2[Worker 2] -->|SKIP LOCKED + lease| C
  W3[Worker N] -->|SKIP LOCKED + lease| C
```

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

## 1. The Quartz model

**Key idea:** a Job is the code, a JobDetail a named registration with data, a Trigger decides when, the Scheduler dispatches onto a thread pool, the JobStore stores it all.

| Part | Role |
| --- | --- |
| `Job` | interface with `execute(JobExecutionContext)` |
| `JobDetail` | Job + `JobKey` + `JobDataMap` + `durable`, `requestsRecovery` flags |
| `Trigger` | `CronTrigger`, `SimpleTrigger`, `CalendarIntervalTrigger` |
| `Scheduler` | Hands due triggers to the thread pool (`org.quartz.threadPool.threadCount`, 10 by default in Spring Boot) |
| `JobStore` | `RAMJobStore` (lost on restart) or the JDBC JobStore (`QRTZ_*` tables), required for clustering |

Unlike `@Scheduled`: schedules are created at runtime through the API (`scheduler.scheduleJob(...)`), survive restarts, and can be paused, rescheduled or fired on demand.

::::deep[The parts in detail]
- One Job class can have many JobDetails with different data; one JobDetail can have many triggers; triggers have priority and a time zone. `SimpleTrigger` repeats N times every X seconds.
- The JDBC JobStore is also needed for catch-up after restart.
- Every firing, the `JobFactory` creates **a new instance** of the Job class, so don't keep state in fields. Spring Boot uses `SpringBeanJobFactory` to inject beans into jobs.
::::

### 1.1. Two annotations interviewers ask about

**Key idea:** if you use `@PersistJobDataAfterExecution`, you almost always need `@DisallowConcurrentExecution`.

| Annotation | What it does |
| --- | --- |
| `@DisallowConcurrentExecution` | Forbids overlapping runs of **the same JobDetail**; per `JobKey`, not per class, and it holds across nodes |
| `@PersistJobDataAfterExecution` | Saves the JobDataMap after each run: counters, "last synced id" |

::::deep[A Quartz job in Spring Boot]
- Two JobDetails of the same class (say, syncing two merchants) can still run in parallel. In a cluster the "running" state lives in the database.
- A job running longer than its period: the next firing waits, and past `misfireThreshold` it becomes a misfire.
- Without `@DisallowConcurrentExecution`, two parallel runs overwrite each other's JobDataMap.

```java
@DisallowConcurrentExecution
@PersistJobDataAfterExecution
public class SyncOrdersJob extends QuartzJobBean {

    private final OrderSyncService sync;                 // injected via SpringBeanJobFactory
    SyncOrdersJob(OrderSyncService sync) { this.sync = sync; }

    @Override
    protected void executeInternal(JobExecutionContext ctx) throws JobExecutionException {
        JobDataMap data = ctx.getJobDetail().getJobDataMap();
        long lastId = data.getLongValue("lastSyncedId");
        long newLast = sync.syncAfter(lastId, 5_000);    // idempotent: upsert by id
        data.put("lastSyncedId", newLast);               // saved thanks to @PersistJobDataAfterExecution
    }
}

@Configuration
class QuartzJobs {
    @Bean
    JobDetail syncOrdersJob() {
        return JobBuilder.newJob(SyncOrdersJob.class)
                .withIdentity("sync-orders")
                .usingJobData("lastSyncedId", 0L)
                .storeDurably()
                .requestRecovery()                        // if a node dies mid-run, another re-runs it
                .build();
    }

    @Bean
    Trigger syncOrdersTrigger(JobDetail syncOrdersJob) {
        return TriggerBuilder.newTrigger()
                .forJob(syncOrdersJob)
                .withIdentity("sync-orders-every-5m")
                .withSchedule(CronScheduleBuilder.cronSchedule("0 */5 * * * ?")
                        .inTimeZone(TimeZone.getTimeZone("Asia/Ho_Chi_Minh"))
                        .withMisfireHandlingInstructionFireAndProceed())   // missed: fire once now
                .build();
    }
}
```

```properties
spring.quartz.job-store-type=jdbc
spring.quartz.jdbc.initialize-schema=never          # create the QRTZ_* tables with Flyway/Liquibase
spring.quartz.properties.org.quartz.scheduler.instanceId=AUTO
spring.quartz.properties.org.quartz.jobStore.isClustered=true
spring.quartz.properties.org.quartz.threadPool.threadCount=10
```

Note: Quartz cron starts with seconds and uses `?` for one of the two day fields; see the three cron "dialects" in the post on [cron jobs](/en/posts/cron-job).
::::

## 2. How a Quartz cluster works

**Key idea:** there is no master; whichever node grabs the `TRIGGER_ACCESS` row lock in `QRTZ_LOCKS` first gets the trigger.

| Step | What happens |
| --- | --- |
| 1. Config | `org.quartz.jobStore.isClustered=true`, own `instanceId` (`AUTO`), same `instanceName`, same database |
| 2. Claim | `SELECT * FROM QRTZ_LOCKS WHERE SCHED_NAME = ? AND LOCK_NAME = 'TRIGGER_ACCESS' FOR UPDATE`, mark `ACQUIRED`, record in `QRTZ_FIRED_TRIGGERS`, commit |
| 3. Check-in | Periodic writes to `QRTZ_SCHEDULER_STATE` (`clusterCheckinInterval`); silent too long means dead |
| 4. Recovery | Others take over a dead node's triggers and re-run jobs with `requestsRecovery=true` |

A cluster is for **fault tolerance** and **no duplicate runs**, not load splitting: whoever grabs the lock first gets the work.

:::pitfall[Clock skew between Quartz nodes]{level=senior}
A node 2 minutes fast fires triggers 2 minutes early, and the others may think it's dead and "recover" its job, so the job runs twice. Sync clocks (NTP) on every node; containers use the host's clock, so check the hosts.
:::

::::deep[Limits of a Quartz cluster]
- Other nodes block on that `FOR UPDATE` until the lock is released, and then no longer see those triggers. Load distribution is uneven and not guaranteed.
- Quartz relies on each node's clock to know when triggers are due and which node hasn't checked in; the Quartz docs require NTP.
- Never point a **non-clustered** instance at the same tables: it doesn't take the lock and will run jobs twice.
- The `QRTZ_*` tables become a bottleneck at scale: thousands of triggers a second turn the `TRIGGER_ACCESS` lock into a queue. Quartz suits hundreds or thousands of scheduled jobs, not millions of individual timers (use a delay queue or a timing wheel).
::::

## 3. Misfires: what happens when a firing is missed

**Key idea:** a trigger misses when every thread is busy, the scheduler is down, or the previous run is still going; late by more than `misfireThreshold` (60 seconds by default), the misfire instruction applies.

| Instruction (CronTrigger) | Behaviour | Fits |
| --- | --- | --- |
| `FIRE_ONCE_NOW` (cron's default) | fire **once** right away | sync, clean-up |
| `DO_NOTHING` | skip missed firings, wait for the next | "good morning" messages |
| `IGNORE_MISFIRE_POLICY` | fire **all** missed firings | per-period work, idempotent per period |

App down for 3 hours, job every 5 minutes: `FIRE_ONCE_NOW` runs once, `IGNORE_MISFIRE_POLICY` 36 times in a row. Per-period jobs should take **the period to process** from data, not from when they run.

::::deep[Misfires in detail]
- Missing because the previous run is still going is the `@DisallowConcurrentExecution` case.
- `FIRE_ONCE_NOW` is cron's default smart policy, then it follows the schedule: late beats never. `DO_NOTHING` also fits hourly reports that no longer matter. `IGNORE_MISFIRE_POLICY` fires back to back on startup, for work that must not skip a period.
- For example a daily fee job reads "last day computed"; then any number of catch-up runs is still correct.
::::

## 4. Big jobs: split into chunks for many workers

**Key idea:** the scheduler only **triggers** a planner; the planner splits chunks, workers on every node claim them with a lease, and a dead worker's lease expires so the chunk is claimed again.

Example: emailing 10 million users sequentially takes 2 days (about 17 ms per email).

| Concern | How |
| --- | --- |
| **Split** | By `user_id` ranges (10,000 users per chunk → 1,000 chunks), not by `OFFSET` |
| **Claim** | `SELECT … FOR UPDATE SKIP LOCKED`, set `owner` and `lease_until` |
| **Idempotent** | Key `campaign_id + user_id`, so a redone chunk sends no duplicates |
| **Speed** | A quota of 1,000 emails/s still means nearly 3 hours for 10 million: one shared rate limiter |
| **Monitoring** | Chunks by status, an ETA, a stop switch |

```sql
-- A worker claims a chunk: one nobody is working on, or one whose lease has expired
UPDATE job_chunk
SET status = 'RUNNING', owner = :worker, lease_until = now() + interval '5 minutes', attempts = attempts + 1
WHERE id = (
    SELECT id FROM job_chunk
    WHERE job_id = :job AND (status = 'PENDING' OR (status = 'RUNNING' AND lease_until < now()))
    ORDER BY id
    LIMIT 1
    FOR UPDATE SKIP LOCKED
)
RETURNING id, from_user_id, to_user_id;

-- Done: only the lease owner may mark it (a worker presumed dead can't overwrite)
UPDATE job_chunk SET status = 'DONE', finished_at = now()
WHERE id = :id AND owner = :worker AND status = 'RUNNING';
```

:::tradeoff[Chunks in a table, messages on a queue, or Spring Batch partitioning]{level=senior}
- **Chunk table + `SKIP LOCKED`**: only needs the database you have, progress visible with SQL; claiming load sits on the main DB.
- **One message per chunk** (Kafka, SQS, RabbitMQ): workers scale on queue depth; progress and "stop the whole job" are extra work.
- **Spring Batch** (partitioning, remote partitioning): restart from where it stopped, heavier; fits multi-step ETL.
:::

::::deep[Chunking details and comparing the options]
- `OFFSET` breaks because changing data shifts the pages. `SKIP LOCKED` gives each worker a different chunk without waiting on others.
- Idempotency via a `UNIQUE` table or a per-user status table. Speed example: 50 parallel threads, but the quota is the cap. Stop switch: workers check a flag before each chunk.
- A chunk table suits thousands to hundreds of thousands of chunks, with stop/rerun per chunk.
- Messages: retries and dead letters come built in (SQS/RabbitMQ); with Kafka the useful worker count can't exceed the partitions.
- Spring Batch has steps, chunks and metadata tables tracking progress built in; heavier to learn and configure.
- Whichever you choose: the scheduler (Quartz, ShedLock, a Kubernetes CronJob) only triggers the planner; see the scheduler comparison table in the post on [cron jobs](/en/posts/cron-job).
::::

## Exercises

### Exercise 1: Simulating workers claiming leased chunks

Split 10 million users into chunks of 10,000. Eight workers claim chunks in parallel; `worker-3` dies while holding the first chunk it gets. After the lease expires, that chunk must be redone. Check: every chunk is `DONE`, and no chunk is marked done twice.

::::deep[Solution to Exercise 1]
```java
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

/** Simulates a job_chunk table: each chunk is a user_id range, workers claim chunks with a lease. */
public class ChunkedJob {
    enum Status { PENDING, RUNNING, DONE }

    static final class Chunk {
        final int id; final long fromUser; final long toUser;
        Status status = Status.PENDING; String owner; long leaseUntil; int attempts;
        Chunk(int id, long from, long to) { this.id = id; this.fromUser = from; this.toUser = to; }
    }

    private final List<Chunk> chunks = new ArrayList<>();
    private final AtomicLong clock = new AtomicLong();                  // simulated time (ms)
    private final ConcurrentHashMap<Integer, AtomicInteger> completions = new ConcurrentHashMap<>();
    static final long LEASE_MS = 5_000;

    ChunkedJob(long users, long chunkSize) {
        int id = 0;
        for (long from = 1; from <= users; from += chunkSize)
            chunks.add(new Chunk(id++, from, Math.min(users, from + chunkSize - 1)));
    }

    /** Equivalent to: UPDATE job_chunk SET status='RUNNING', owner=?, lease_until=now+5s
     *  WHERE id = (SELECT id FROM job_chunk WHERE status='PENDING'
     *              OR (status='RUNNING' AND lease_until < now) LIMIT 1 FOR UPDATE SKIP LOCKED) */
    synchronized Chunk claim(String worker) {
        long now = clock.get();
        for (Chunk c : chunks) {
            boolean free = c.status == Status.PENDING || (c.status == Status.RUNNING && c.leaseUntil < now);
            if (free) {
                c.status = Status.RUNNING; c.owner = worker; c.leaseUntil = now + LEASE_MS; c.attempts++;
                return c;
            }
        }
        return null;
    }

    /** Only the current lease owner may mark it DONE (fencing on owner). */
    synchronized boolean complete(Chunk c, String worker) {
        if (c.status != Status.RUNNING || !worker.equals(c.owner)) return false;
        c.status = Status.DONE;
        completions.computeIfAbsent(c.id, k -> new AtomicInteger()).incrementAndGet();
        return true;
    }

    public static void main(String[] args) throws Exception {
        ChunkedJob job = new ChunkedJob(10_000_000, 10_000);              // 1,000 chunks
        AtomicBoolean crashed = new AtomicBoolean();
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int w = 1; w <= 8; w++) {
                String name = "worker-" + w;
                pool.submit(() -> {
                    Chunk c;
                    while ((c = job.claim(name)) != null) {
                        if (name.equals("worker-3") && crashed.compareAndSet(false, true)) {
                            return null;                                   // dies while holding a chunk
                        }
                        job.clock.addAndGet(1);                            // "send" 10,000 emails
                        job.complete(c, name);
                    }
                    return null;
                });
            }
        }
        // The abandoned chunk's lease expires; a recovery pass picks up what's left
        job.clock.addAndGet(LEASE_MS + 1);
        Chunk c;
        while ((c = job.claim("worker-recovery")) != null) job.complete(c, "worker-recovery");

        long done = job.chunks.stream().filter(x -> x.status == Status.DONE).count();
        long twice = job.completions.values().stream().filter(v -> v.get() > 1).count();
        long retried = job.chunks.stream().filter(x -> x.attempts > 1).count();
        System.out.println("chunks=" + job.chunks.size() + " done=" + done
                + " doneTwice=" + twice + " retriedAfterCrash=" + retried);
    }
}
```

Run `java ChunkedJob.java` (JDK 21):

```
chunks=1000 done=1000 doneTwice=0 retriedAfterCrash=1
```

`synchronized` plays the database row lock. `owner` in `complete` is the fencing: if worker-3 was only slow (a long GC) rather than dead, by the time it returns the chunk belongs to someone else and its completion is rejected. But the emails it already sent can't be recalled, so each email send must still be idempotent by `campaign_id + user_id`.
::::

### Exercise 2: Choosing misfire instructions

The app is down from 01:00 to 04:00 for maintenance. Choose a misfire instruction for: (a) an order sync job every 5 minutes, (b) a "morning digest" job at 03:00, (c) a daily interest job at 02:00.

::::deep[Solution to Exercise 2]
- **(a)** `FIRE_ONCE_NOW`: one sync at 04:00 picks up every order since the last checkpoint (kept in the JobDataMap or a table); no need to run 36 times.
- **(b)** `DO_NOTHING`: a 03:00 digest sent at 04:00 might still be fine, but if the app only comes back at 10:00 a "morning digest" is pointless. If you still want a bounded late send, check inside the job: past 07:00, skip it.
- **(c)** No period may be skipped, but don't rely on how many times Quartz catches up. The job reads "last day with interest computed" and computes each day up to yesterday, one transaction per day with a unique key `(account_id, date)`. With that, `FIRE_ONCE_NOW` is enough and any number of reruns is still correct.
::::

## Remember

- [ ] Tell Job, JobDetail, Trigger and JobStore apart; a Job keeps no state in fields.
- [ ] Explain how the `QRTZ_LOCKS` lock prevents duplicate runs, and why clocks must be synchronized.
- [ ] `@DisallowConcurrentExecution` applies per JobDetail and goes with `@PersistJobDataAfterExecution`.
- [ ] Choose a misfire instruction from what the job does.
- [ ] A cluster doesn't split load; chunk big jobs with leases.
- [ ] Chunks must be idempotent, fenced on `owner` and rate-limited.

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
