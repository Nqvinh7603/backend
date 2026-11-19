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

`@Scheduled` plus ShedLock is enough for "run one job a night on one pod". When you need dynamic schedules (users booking their own times), catch-up runs after missed times, or a job too big for one machine, you need a real scheduler and a way to split work. This post covers Quartz clustering and chunking big jobs. Read [cron jobs and @Scheduled](/en/posts/cron-job) first, especially the part about running on several instances.

:::summary
- Quartz separates **work** (Job, JobDetail) from **schedule** (Trigger); the JobStore keeps both, in RAM or in a database.
- By default every run gets a **new Job instance**; state between runs lives in the JobDataMap, not in fields.
- Cluster: every node shares the `QRTZ_*` tables and acquires triggers under the `QRTZ_LOCKS` row lock (`SELECT … FOR UPDATE`), so each firing runs on **one** node.
- A node dying mid-run: other nodes notice via check-ins and re-run jobs marked `requestsRecovery`. So jobs must be idempotent.
- Misfire: a trigger late by more than `misfireThreshold` (60 seconds by default) is handled by its misfire instruction: fire once now, do nothing, or fire them all.
- A Quartz cluster does **not** split one job across nodes. For big jobs: a planner job splits work into chunks, and many workers claim chunks with a lease (`FOR UPDATE SKIP LOCKED`).
- #1 trap: clock skew between nodes. A Quartz cluster requires synchronized clocks (NTP), or triggers fire at the wrong time and nodes get declared dead.

**Picture it:** Quartz is like a hospital rota: the schedule is in one shared book, whoever arrives first signs for a shift and works it; an operation too big for one surgeon is split by the head of department across several.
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

**Key idea:** a Job is the code that runs; a JobDetail is a named "registration" of a Job with its data; a Trigger decides when it runs; the Scheduler dispatches onto a thread pool; the JobStore stores it all.

| Part | Role | Notes |
| --- | --- | --- |
| `Job` | interface with `execute(JobExecutionContext)` | business code |
| `JobDetail` | Job + key (`JobKey`) + `JobDataMap` + `durable`, `requestsRecovery` flags | one Job class can have many JobDetails with different data |
| `Trigger` | the schedule: `CronTrigger`, `SimpleTrigger` (repeat N times every X seconds), `CalendarIntervalTrigger` | one JobDetail can have many triggers; triggers have priority and a time zone |
| `Scheduler` | takes due triggers, hands them to the thread pool | `org.quartz.threadPool.threadCount`, 10 by default in Spring Boot |
| `JobStore` | `RAMJobStore` (lost on restart) or the JDBC JobStore (`QRTZ_*` tables) | clustering and catch-up after restart need JDBC |

- Every firing, the `JobFactory` creates **a new instance** of the Job class. Don't keep state in Job fields; Spring Boot uses `SpringBeanJobFactory` to inject beans into jobs.
- Unlike `@Scheduled`: schedules can be created at runtime through the API (`scheduler.scheduleJob(...)`), survive restarts, and can be paused, rescheduled or fired on demand.

### 1.1. Two annotations interviewers ask about

**Key idea:** `@DisallowConcurrentExecution` forbids two overlapping runs of **the same JobDetail**; `@PersistJobDataAfterExecution` saves the JobDataMap after each run. If you use the second, you almost always need the first.

- `@DisallowConcurrentExecution` applies per `JobKey`, not per class: two JobDetails of the same class (say, syncing two merchants) can still run in parallel. In a cluster it also holds across nodes, because the "running" state lives in the database.
- A job running longer than its period: the next firing has to wait, and if it waits past `misfireThreshold` it becomes a misfire.
- `@PersistJobDataAfterExecution` suits counters or "last synced id". Without `@DisallowConcurrentExecution`, two parallel runs overwrite each other's JobDataMap.

::::deep[A Quartz job in Spring Boot]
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

**Key idea:** there is no "master" node. Every node reads the `QRTZ_*` tables; to take due triggers a node must grab the `TRIGGER_ACCESS` row lock in `QRTZ_LOCKS`, record the fired triggers in `QRTZ_FIRED_TRIGGERS`, and only then release the lock. Whoever is fastest runs it.

1. Set `org.quartz.jobStore.isClustered=true`; each node has its own `instanceId` (`AUTO`), the same `instanceName`, the same database.
2. The scheduler loop: `SELECT * FROM QRTZ_LOCKS WHERE SCHED_NAME = ? AND LOCK_NAME = 'TRIGGER_ACCESS' FOR UPDATE`, fetch triggers about to be due, mark them `ACQUIRED`, commit. Other nodes block on that `FOR UPDATE` until the lock is released, and then no longer see those triggers.
3. Each node periodically **checks in** to `QRTZ_SCHEDULER_STATE` (`clusterCheckinInterval`). A node that hasn't checked in for too long is considered dead; others take over its triggers and re-run jobs with `requestsRecovery=true`.
4. Load distribution is uneven and not guaranteed: whichever node grabs the lock first gets the work. A Quartz cluster is for **fault tolerance** and **no duplicate runs**, not for splitting a big job.

:::pitfall[Clock skew between Quartz nodes]{level=senior}
A Quartz cluster relies on each node's clock to know when triggers are due and which node hasn't checked in for a while. A node 2 minutes fast fires triggers 2 minutes early, and the others may think it's dead and "recover" its job, so the job runs twice. The Quartz docs require clock synchronization (NTP) on every node; containers use the host's clock, so check the hosts.
:::

- Never point a **non-clustered** instance at the same tables: it doesn't take the lock and will run jobs twice.
- The `QRTZ_*` tables become a bottleneck at scale: thousands of triggers a second turn the `TRIGGER_ACCESS` lock into a queue. Quartz suits hundreds or thousands of scheduled jobs, not millions of individual timers (use a delay queue or a [timing wheel](/en/posts/he-thong-liveness-timing-wheel-va-disruptor)).

## 3. Misfires: what happens when a firing is missed

**Key idea:** a trigger misses its time when every thread is busy, the scheduler is down, or the previous run is still going (with `@DisallowConcurrentExecution`). Late by more than `misfireThreshold` (60 seconds by default), Quartz applies that trigger's misfire instruction.

| Instruction (CronTrigger) | Behaviour | Fits |
| --- | --- | --- |
| `FIRE_ONCE_NOW` (cron's default smart policy) | fire **once** right away, then follow the schedule | sync, clean-up: late beats never |
| `DO_NOTHING` | skip the missed firings, wait for the next scheduled one | hourly reports that no longer matter, "good morning" messages |
| `IGNORE_MISFIRE_POLICY` | fire **all** missed firings, back to back | per-period work that must not skip a period (needs idempotency per period) |

- App down for 3 hours, job every 5 minutes: `FIRE_ONCE_NOW` runs once, `IGNORE_MISFIRE_POLICY` runs 36 times in a row on startup.
- Per-period jobs (daily fees) should take **the period to process** from data ("last day computed"), not from when the job happens to run; then any number of catch-up runs is still correct.

## 4. Big jobs: split into chunks for many workers

**Key idea:** the scheduler should only **trigger**, not do all the heavy work itself. A planner job runs on one node and splits the work into many small chunks with state; workers on every node claim chunks with a lease, process them and mark them done. If a worker dies, its lease expires and the chunk is claimed again.

An example from an interview question: emailing 10 million users sequentially takes 2 days (about 17 ms per email).

- **Split**: by fixed `user_id` ranges (10,000 users per chunk → 1,000 chunks), not by `OFFSET` (changing data shifts the pages).
- **Claim**: `SELECT … FOR UPDATE SKIP LOCKED` so each worker gets a different chunk without waiting on others; set `owner` and `lease_until`.
- **Idempotent**: each email keyed by `campaign_id + user_id` (a `UNIQUE` table or a per-user status table), so a redone chunk doesn't send duplicates.
- **Real speed is capped by the email provider**: 50 parallel threads but a quota of 1,000 emails/s means nearly 3 hours for 10 million; one rate limiter shared by all workers.
- **Monitoring**: chunk counts by status, an ETA, a stop switch (workers check a flag before each chunk).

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
- **Chunk table + `SKIP LOCKED`**: only needs the database you already have, progress is visible with SQL, stop/rerun per chunk. Good for thousands to hundreds of thousands of chunks; the claiming load sits on the main database.
- **One message per chunk** (Kafka, SQS, RabbitMQ): workers scale on queue depth, retries and dead letters come built in (SQS/RabbitMQ). Progress and "stop the whole job" are extra work; with Kafka the useful worker count can't exceed the partitions.
- **Spring Batch** (partitioning, remote partitioning): steps, chunks, restart from where it stopped, and metadata tables tracking progress come built in. Heavier to learn and configure; fits multi-step ETL jobs.
- Whichever you choose: the scheduler (Quartz, ShedLock, a Kubernetes CronJob) only triggers the planner; see the scheduler comparison table in the post on [cron jobs](/en/posts/cron-job).
:::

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

`synchronized` plays the database row lock; `owner` in `complete` is the fencing: if worker-3 was only slow (a long GC) rather than dead, by the time it returns the chunk belongs to someone else and its completion is rejected. But the emails it already sent can't be recalled, so each email send must still be idempotent by `campaign_id + user_id`.
::::

### Exercise 2: Choosing misfire instructions

The app is down from 01:00 to 04:00 for maintenance. Choose a misfire instruction for: (a) an order sync job every 5 minutes, (b) a "morning digest" job at 03:00, (c) a daily interest job at 02:00.

::::deep[Solution to Exercise 2]
- **(a)** `FIRE_ONCE_NOW`: one sync at 04:00 picks up every order since the last checkpoint (kept in the JobDataMap or a table); no need to run 36 times.
- **(b)** `DO_NOTHING`: a 03:00 digest sent at 04:00 might still be fine, but if the app only comes back at 10:00 a "morning digest" is pointless. If you still want a bounded late send, check inside the job: past 07:00, skip it.
- **(c)** No period may be skipped, but don't rely on how many times Quartz catches up: the job reads "last day with interest computed" and computes each day up to yesterday, one transaction per day with a unique key `(account_id, date)`. With that, `FIRE_ONCE_NOW` is enough and any number of reruns is still correct.
::::

## Remember

- Can you tell Job, JobDetail, Trigger and JobStore apart, and explain why a Job keeps no state in fields?
- Can you explain how the `QRTZ_LOCKS` lock prevents duplicate runs in a cluster, and why clocks must be synchronized?
- Do you know `@DisallowConcurrentExecution` applies per JobDetail and goes with `@PersistJobDataAfterExecution`?
- Can you choose a misfire instruction from what the job does?
- Can you design splitting a big job into leased, idempotent, rate-limited chunks?

## Interview questions

### Junior

:::interview[How do Job, JobDetail and Trigger differ in Quartz?]{level=junior}
**A Job is the class with the code to run; a JobDetail is a registration of that Job with its own name and data; a Trigger is the schedule that decides when the JobDetail runs.**

One Job class can have many JobDetails (one per merchant), and one JobDetail can have many Triggers (office hours and weekends differ).
:::

:::interview[Why does Quartz create a new Job instance for every run?]{level=junior}
**So runs don't share state through fields: two triggers firing at once on one instance would race, and in a cluster a field in one JVM means nothing to another node.**

State needed between runs goes in the `JobDataMap` (stored in the JobStore) or in the business database.
:::

### Mid

:::interview[How does a Quartz cluster make sure a job doesn't run on two nodes at once?]{level=mid}
**The nodes share the `QRTZ_*` tables; to take due triggers a node must acquire the `TRIGGER_ACCESS` row lock in `QRTZ_LOCKS` with `SELECT … FOR UPDATE`, mark the triggers as acquired and then release it. Other nodes wait for the lock and then no longer see those triggers.**

Conditions: `isClustered=true` on every node, distinct `instanceId`s, the same database, synchronized clocks, and no non-clustered instance pointing at the same tables. When a node dies, others notice via check-ins and re-run jobs marked `requestsRecovery`, so jobs must still be idempotent.
:::

:::interview[What does `@DisallowConcurrentExecution` do? Can two JobDetails of the same class run in parallel?]{level=mid}
**It forbids two overlapping runs of the same JobDetail (by `JobKey`); two different JobDetails sharing a class can still run in parallel.**

In a cluster the restriction holds across nodes because it's based on database state. A job running longer than its period makes the next firing wait, possibly into a misfire. Use it with `@PersistJobDataAfterExecution` so two runs don't overwrite each other's JobDataMap.
:::

:::interview[What is a misfire in Quartz and how do you handle it?]{level=mid}
**A trigger that missed its time by more than `misfireThreshold` (60 seconds by default), because the scheduler was down, threads were exhausted, or the previous run was still going. Quartz applies the trigger's misfire instruction: fire once now, do nothing, or fire every missed run.**

Choose by business meaning: syncs fire once; time-of-day messages are skipped; per-period work computes the missing periods from data rather than relying on the number of catch-up firings.
:::

### Senior

:::interview[A job emailing 10 million users takes 2 days. How do you redesign it?]{level=senior}
**Split it into a planner job (run once, on one node) that divides users into chunks by id range, and many workers on many nodes claiming chunks with `FOR UPDATE SKIP LOCKED` and a lease; each email is idempotent by `campaign_id + user_id`; the overall rate is capped by the email provider's quota.**

- 2 days for 10 million is ~17 ms per email sequentially: the bottleneck is network waiting, so parallelism is the right lever.
- Redo the maths with the quota: 1,000 emails/s is nearly 3 hours; faster means a bigger plan or several providers.
- Chunks carry status, attempt count, last error; a chunk that keeps failing stops for a human.
- Track progress, ETA, an emergency stop; honour unsubscribes at send time.
- Alternatives: one message per chunk on a queue, or Spring Batch remote partitioning.
:::

:::interview[When do you choose a Quartz cluster, ShedLock, or a Kubernetes CronJob?]{level=senior}
**ShedLock when you just need "this fixed job runs on one instance"; Quartz when you need dynamic schedules created at runtime, catch-up runs, pause/reschedule via an API and node failover; a Kubernetes CronJob when the job is a standalone process that exits when done.**

- ShedLock: light, one table, but no misfire handling and no dynamic schedules.
- Quartz: 11 tables, and the database lock becomes a bottleneck with very many triggers; it doesn't split jobs.
- CronJob: resource isolation, `concurrencyPolicy: Forbid`, but each run is a new pod (slow JVM startup), and the schedule lives in a manifest.
- Millions of individual timers (per-user reminders): none of the above; use a delay queue or a sorted set/timing wheel.
:::

:::interview[A worker holding a chunk is paused by GC for 6 minutes, its 5-minute lease expires and another worker takes the chunk. What happens, and how do you prevent damage?]{level=senior}
**Two workers process the same chunk: the old one wakes up and keeps sending, possibly duplicating emails. Prevent it with fencing (only the current lease owner can write results) plus idempotency on each small task, because fencing can't undo work already done.**

- `UPDATE … WHERE id = ? AND owner = ?` (or an increasing version/fencing token) so the old worker can't mark it `DONE`.
- Workers renew their lease periodically while working (a heartbeat) and check they still hold it before each small batch.
- Each email keyed by `campaign_id + user_id` in a `UNIQUE` table: the second send is stopped there.
- It's the same problem as an expired distributed lock; see the [Redis distributed lock review](/en/posts/redis-distributed-lock-review).
:::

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
