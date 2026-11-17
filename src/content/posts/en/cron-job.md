---
title: "Cron jobs: cron expressions, Spring @Scheduled and running jobs safely in production"
description: "How Unix, Spring and Quartz cron syntax differ, the traps in @Scheduled, running on many instances with ShedLock, deleting data in batches and backing up before you delete."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [cron-expression, scheduled, shedlock, quartz, batch-delete, idempotency]
---

A lot of backend work isn't triggered by a user request; it has to **run on a schedule**: cleaning up old data, sending a summary email every morning, end-of-day payment reconciliation, refreshing caches. **Cron jobs** are how you schedule that kind of work.

This post starts from a concrete problem, walks through cron expression syntax (and the very bug-prone differences between Unix, Spring and Quartz), then covers `@Scheduled` in Spring Boot and everything you need to worry about once a job runs for real in production: multiple instances, duplicate runs, deleting millions of rows, time zones.

## 1. The problem

Context: the system uses **soft deletes**: when a user deletes something, we just set `status` to `INACTIVE` instead of removing the row.

The problem:

- `INACTIVE` rows stay in the database **forever**.
- Tables keep growing, indexes get bigger, queries slow down, backups take longer, storage costs climb.

The fix: a **cron job** that periodically **backs up and then hard-deletes** rows that have been `INACTIVE` for more than X months.

## 2. What a cron job is

A cron job is a task scheduled to run **periodically** or **at a specific time**. The name comes from `cron`, the Unix scheduling daemon.

Why bother:

- **Automates repetitive work**: backups, emails, data syncs, cleanup.
- **Saves effort**: nobody has to remember to run it by hand.
- **On time and consistent**: it runs on schedule, the same way every time (as long as you handle the failure modes in section 6).

## 3. Cron expressions

### Three different "dialects"

This is where most mistakes happen. There's no single cron standard; each system reads expressions a little differently.

| | Unix crontab / Kubernetes CronJob | Spring `CronExpression` (5.3+) | Quartz |
| --- | --- | --- | --- |
| Number of fields | **5** | **6** | **6 or 7** |
| Order | min hour day month weekday | **sec** min hour day month weekday | sec min hour day month weekday [year] |
| Year field | No | **No** | Yes (optional) |
| Numeric day-of-week | 0-7 (0 and 7 = Sun) | 0-7 (0 and 7 = Sun), 1 = MON | **1-7 (1 = Sun)**, 2 = MON |
| `?` | No | Yes (treated like `*`) | **Required** in exactly one of the two day fields |
| `L`, `W`, `#` | No (standard cron) | **Yes** (since Spring 5.3) | Yes |
| Both day-of-month and day-of-week set | **OR** (either matches) | **AND** (both must match) | Not allowed |
| Macros like `@daily`, `@hourly` | Yes (+ `@reboot`) | Yes (`@yearly`, `@monthly`, `@weekly`, `@daily`, `@midnight`, `@hourly`) | No |

:::pitfall[Cron expressions aren't portable between Unix, Spring and Quartz]{level=mid}
Unix crontab has 5 fields, Spring has 6 (adds seconds, no year), Quartz has 6-7 and numbers Sunday as 1. Three practical consequences:

1. **The same number can mean two different days.** `5L` in Spring is "last Friday of the month"; in Quartz it's "last **Thursday**" (because Quartz numbers Sunday as 1). Use **names** (`MON`, `FRI`, `SAT`) instead of numbers so the dialect doesn't matter.
2. **Copying an expression between systems means translating it.** crontab.guru is a tool for 5-field Unix syntax; paste a 6-field Spring expression in and you'll get the wrong answer. Cronmaker produces Quartz syntax.
3. `0 0 0 13 * FRI` in Spring means "midnight on **Friday the 13th**" (AND); in Unix, `0 0 13 * 5` means "every 13th **and** every Friday" (OR).
:::

### The fields (Spring)

| Position | Field | Values |
| --- | --- | --- |
| 1 | second | 0-59 |
| 2 | minute | 0-59 |
| 3 | hour | 0-23 |
| 4 | day-of-month | 1-31 |
| 5 | month | 1-12 or `JAN`-`DEC` |
| 6 | day-of-week | 0-7 (0 and 7 are Sunday) or `SUN`-`SAT` |

> A correction: the course material describes the format as `[second] minute hour day-of-month month day-of-week [year]` with day-of-week as 0-6 (0 = Sunday). That mixes the three dialects. In Spring: seconds are always there, **there's no year**, and day-of-week accepts 0-7. In Quartz: 1-7, with 1 being Sunday.

### Special characters

| Character | Meaning | Example (Spring) |
| --- | --- | --- |
| `*` | every value | `*` in the hour field: every hour |
| `-` | range | `9-17` in the hour field: 9 through 17, inclusive |
| `,` | list | `MON,WED,FRI` |
| `/` | increment: `start/step` | `5/15` in the minute field: minutes 5, 20, 35, 50 |
| `?` | "don't care", only in the day fields | `0 0 0 15 5 ?`: midnight on May 15, any weekday |
| `L` in day-of-month | last day of the month | `L`: Jan 31, Feb 28 (non-leap year)... |
| `L-n` | n days before the last day of the month | `L-3`: the **28th** in a 31-day month |
| `nL` in day-of-week | the last given weekday of the month | `FRIL` or `5L`: last Friday of the month |
| `nW` | nearest weekday (Mon-Fri) to day n, **never crossing into another month** | `10W` |
| `LW` | last weekday of the month | |
| `d#n` | the nth occurrence of weekday d in the month | `SAT#3`: third Saturday of the month |

:::til[`nW` in cron never crosses into another month]
`nW` (Spring 5.3+, Quartz) is the weekday (Mon-Fri) nearest to day n. How `W` works for `10W`:

- The 10th is a weekday: run on the 10th.
- The 10th is a Saturday: run on Friday the 9th.
- The 10th is a Sunday: run on Monday the 11th.
- Edge case: for `1W`, if the 1st is a Saturday it runs on **Monday the 3rd**, not on the last day of the previous month.
:::

How `#` works: `6#3` (Spring) or `SAT#3` is the third Saturday of the month. `FRI#5` only fires in months that have five Fridays; other months are skipped.

> About how trustworthy these tables are: I ran every expression through Spring 6.2's `CronExpression.parse(...).next(...)`.

:::til[A bare `L` in day-of-week: an error in Spring, Saturday in Quartz]
A bare `L` in the day-of-week field is **invalid** in Spring ("No day-of-week before 'L'"), unlike Quartz, where a bare `L` there means Saturday. In Spring you name the weekday, e.g. `FRIL` or `5L` for the last Friday of the month.
:::

### Verified examples (Spring)

| Expression | Meaning |
| --- | --- |
| `* * * * * *` | every second |
| `0/30 * * * * *` | every 30 seconds (seconds 0 and 30) |
| `0 0/5 * * * *` | every 5 minutes, starting at minute 0 |
| `0 0-5/2 * * * *` | minutes 0, 2 and 4 of every hour |
| `0 0 0 * * *` | midnight every day |
| `0 15 10 * * *` | 10:15 every day |
| `0 0 0-6 * * *` | on the hour from 00:00 to 06:00 (7 runs) |
| `0 0 6,18 * * *` | 06:00 and 18:00 |
| `0 0 12 * * MON-FRI` | 12:00 Monday to Friday |
| `0 0 12 * * SUN` | 12:00 every Sunday |
| `0 0 0 1 * *` | midnight on the 1st of every month |
| `0 0 0 1-5 * *` | midnight on the 1st through the 5th of every month |
| `0 0 0 15 3 *` | midnight on March 15 every year |
| `0 0 0 1 1 *` | midnight on January 1 every year |
| `0 0 0 * * MON#1` | midnight on the first Monday of the month |
| `0 0 0 * * TUE#2` | midnight on the second Tuesday of the month |
| `0 0 12 * * MON#3` | 12:00 on the third Monday of the month |
| `0 0 0 10W * *` | midnight on the weekday nearest the 10th |
| `0 0 0 L * *` | midnight on the last day of the month |
| `0 0 18 * * FRIL` | 18:00 on the last Friday of the month |
| `-` | a special value `@Scheduled` treats as **disabled** (handy via a property); `CronExpression.parse` itself rejects it |

:::pitfall[Spring cron has no year field, so Quartz-style expressions fail]{level=mid}
A few examples in the course material **don't work in Spring** (`CronExpression` takes exactly 6 fields):

- `0 0 0 1 * ? 2024` and `0 0 0 1 1 ? 2024` have a year field: Spring fails with "Cron expression must consist of 6 fields". That's Quartz syntax. In Spring, if you need a year restriction, check the year in code.
- `0 0 0 1-5 * * ?` has 7 fields and is wrong in both Spring and Quartz. The correct form is `0 0 0 1-5 * ?` (or `0 0 0 1-5 * *` in Spring).
- `0 0 0 10W * *` works in Spring but is **invalid in Quartz**, which requires `?` in the day-of-week field once day-of-month is set.
- The examples that use numbers for weekdays (`2#2`, `1#3`, `6#3`, `5L`) only mean what they say in Spring; in Quartz they're off by one day.
:::

## 4. `@Scheduled` in Spring Boot

Two steps:

1. Enable scheduling with `@EnableScheduling` (on the main class or a `@Configuration` class).
2. Put `@Scheduled` on a `void`, no-argument method of a bean.

```java
@SpringBootApplication
@EnableScheduling
public class ShopApplication { ... }

@Component
@Slf4j
public class ReportJobs {

    @Scheduled(fixedRate = 60_000)                       // every 60s measured from the previous START
    void refreshExchangeRates() { ... }

    @Scheduled(fixedDelay = 30, timeUnit = TimeUnit.SECONDS, initialDelay = 10)
    void pollOutbox() { ... }                            // 30s after the previous run FINISHES

    @Scheduled(cron = "0 0 7 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
    void sendDailySummary() { ... }

    @Scheduled(cron = "${jobs.cleanup.cron:-}")          // from config; defaults to "-" = disabled
    void cleanup() { ... }
}
```

| Attribute | Meaning |
| --- | --- |
| `fixedRate` | Interval between run **starts** |
| `fixedDelay` | Pause measured from when the previous run **finished** |
| `initialDelay` | How long to wait before the first run |
| `cron` | Schedule by cron expression (6 fields) |
| `zone` | Time zone used to evaluate the cron; defaults to the server's time zone |
| `timeUnit` | Unit for numeric values (milliseconds by default) |
| `fixedRateString`, `fixedDelayString`... | String variants supporting `${...}` placeholders and ISO-8601 (`PT30S`) |

### A correction about `fixedRate`

:::pitfall[`fixedRate` runs don't overlap with the default scheduler]{level=mid}
`@Scheduled(fixedRate = ...)` measures the interval between starts. The course material says `fixedRate` reruns after a fixed interval "**regardless** of whether the previous run has finished". With the default scheduler, that's **not true**:

- Spring Boot uses `ThreadPoolTaskScheduler` (backed by `ScheduledThreadPoolExecutor`) by default. By its contract, executions of the **same** fixed-rate task **never run concurrently**: if one run takes longer than the period, the next one simply starts late, right after the previous finishes.
- For `cron`, Spring computes the next run **after the current one finishes**, so any fire times missed while the job was running are **skipped**, not caught up.

Overlap only happens when you make it happen:

- The method is also `@Async`: the scheduler just hands the work to another executor and considers it "done".
- Virtual threads are enabled (`spring.threads.virtual.enabled=true`, Boot 3.2+): Boot switches to `SimpleAsyncTaskScheduler`, which runs each fixed-rate or cron execution on **a new thread**, so runs **can overlap**. `fixedDelay` stays sequential.
:::

## 5. `@Scheduled` traps

### There's only one thread

:::pitfall[All `@Scheduled` jobs share one thread by default]{level=mid}
By default `spring.task.scheduling.pool.size=1`. **Every** `@Scheduled` job in the app shares **one** thread. A cleanup job that takes 40 minutes makes the job that expires OTPs every minute wait 40 minutes.

```yaml
spring:
  task:
    scheduling:
      pool:
        size: 4
      thread-name-prefix: sched-
      shutdown:
        await-termination: true
        await-termination-period: 60s
```

Heavy jobs should hand their work off to a dedicated, bounded executor so the scheduler only does the timekeeping.
:::

### Exceptions don't stop the job, but they're easy to miss

:::pitfall[Exceptions in `@Scheduled` are logged and swallowed, so jobs fail silently]{level=mid}
For repeating `@Scheduled` tasks, the default `ErrorHandler` **logs and swallows** exceptions; the next run still happens. Good, the job doesn't die, but without metrics and alerts it can fail silently for weeks. Catch errors at the job boundary, log with context and emit metrics (Micrometer: since Spring 6.1, `@Scheduled` methods get observations automatically).
:::

### No catch-up

If the app is being deployed, or is down, exactly at 00:00, that run is **lost**. For a job that runs every minute, who cares; for a job that **runs once a year** (like the exercise below), you're waiting another year. Designing jobs as "run often + a data-driven condition" makes them self-healing (see the exercise).

### Running on several instances

:::pitfall[`@Scheduled` runs on every instance, so 3 pods means 3 runs]{level=senior}
`@Scheduled` knows nothing about clusters. Deploy 3 pods and the job runs **3 times**, at the same moment: emails go out three times, reconciliation writes duplicates, deletes fight each other for locks. You need a distributed lock (ShedLock) or a cluster-aware scheduler, and the job still has to be idempotent.
:::

```mermaid
sequenceDiagram
  participant A as Pod A
  participant B as Pod B
  participant L as shedlock table (DB)
  Note over A,B: 00:00:00 both pods fire the job
  A->>L: UPDATE ... SET lock_until = now()+6h WHERE name='purge' AND lock_until has passed
  L-->>A: 1 row updated: lock acquired
  B->>L: same UPDATE
  L-->>B: 0 rows: skip this run
  A->>A: run the job
  A->>L: release (lock_until = max(now, locked_at + lockAtLeastFor))
```

:::tradeoff[Preventing duplicate runs across instances: ShedLock, Quartz cluster, Kubernetes CronJob]{level=senior}
`@Scheduled` runs on every instance. The options for running a job in only one place:

| Approach | Idea | Trade-offs |
| --- | --- | --- |
| **ShedLock** | A lock in DB/Redis/ZooKeeper; whichever instance gets it runs the job | Simple, enough for most cases. It only guarantees "not at the same time"; it isn't a real distributed scheduler (no catch-up, no work distribution) |
| Quartz cluster (JDBC JobStore) | A real distributed scheduler keeping trigger state in the DB | Has misfire policies (catch-up), but heavyweight with many tables |
| Dedicated worker / enable on one instance only | Turn the job on via a property for one deployment | Single point of failure |
| Kubernetes CronJob | The platform runs a container on a schedule | Fully separate from the app; has `concurrencyPolicy: Forbid`, `startingDeadlineSeconds`, `timeZone` |
| External scheduler (Airflow, Temporal, JobRunr, db-scheduler) | Stateful workflows/queues | Most powerful, but one more system to operate |
:::

ShedLock with JDBC:

```java
@Configuration
@EnableScheduling
@EnableSchedulerLock(defaultLockAtMostFor = "PT30M")
class SchedulingConfig {
    @Bean
    LockProvider lockProvider(DataSource dataSource) {
        return new JdbcTemplateLockProvider(
                JdbcTemplateLockProvider.Configuration.builder()
                        .withJdbcTemplate(new JdbcTemplate(dataSource))
                        .usingDbTime()          // use the DB clock, avoiding clock skew between pods
                        .build());
    }
}
```

```sql
CREATE TABLE shedlock (
    name       VARCHAR(64)  PRIMARY KEY,
    lock_until TIMESTAMP    NOT NULL,
    locked_at  TIMESTAMP    NOT NULL,
    locked_by  VARCHAR(255) NOT NULL
);
```

- `lockAtMostFor`: the lock expires after this long if the pod dies mid-run. It must be **longer** than the job's real runtime, or another pod will start a parallel run while the first is still going.
- `lockAtLeastFor`: hold the lock at least this long, so a very fast job doesn't get rerun for the same fire time by a pod whose clock is a few seconds off.

### Idempotency

A lock makes duplicate runs less likely but doesn't eliminate them (locks expire, retries, manual runs). The job must be **idempotent**: running it twice gives the same result as running it once.

- Delete by **condition** (`status = 'INACTIVE' AND updated_at < cutoff`), not by "the list of IDs computed yesterday".
- Write results keyed by a natural key (`report_date`) with a UNIQUE constraint or an upsert.
- For notifications, record a "sent" row keyed by (user, type, date) so later runs skip it.

### Time zones and daylight saving time

Cron is evaluated in `zone`, which defaults to the JVM's time zone (often UTC in containers). `0 0 0 1 6 *` on a UTC server fires at **7 a.m.** Vietnam time. Always set `zone` explicitly.

:::pitfall[Daylight saving time makes a cron job skip a day or run twice]{level=senior}
For time zones with **DST**, I tried the Spring cron `0 30 2 * * *` with `zone = "Europe/Berlin"`:

- On the spring-forward day (2:00 jumps straight to 3:00), 02:30 doesn't exist, and Spring **skips** that day.
- On the fall-back day (3:00 goes back to 2:00), 02:30 happens twice, Spring returns **both** times, and the job **runs twice**.

`Asia/Ho_Chi_Minh` has no DST so you won't hit this, but if you serve several countries, avoid scheduling between 1 and 3 a.m. local time, or use UTC, and keep jobs idempotent.
:::

### Make it testable

- Don't test by waiting for the clock. Move the logic into a service and test that normally.
- Inject a `Clock` instead of calling `LocalDateTime.now()` directly, so you can test the "older than 6 months" condition.
- Unit test the cron expression itself:

```java
@Test
void purgeRunsAtMidnightOnJuneFirst() {
    CronExpression cron = CronExpression.parse("0 0 0 1 6 *");
    LocalDateTime next = cron.next(LocalDateTime.of(2026, 6, 1, 0, 0, 1));
    assertThat(next).isEqualTo(LocalDateTime.of(2027, 6, 1, 0, 0));
}
```

## 6. Deleting old data safely

### Don't delete it all in one go

```sql
-- Dangerous on a large table
DELETE FROM orders WHERE status = 'INACTIVE' AND updated_at < now() - interval '6 months';
```

:::pitfall[One `DELETE` of millions of rows hurts the whole database]{level=mid}
A single `DELETE` that removes millions of rows (e.g. purging old `INACTIVE` rows in one go) will:

- Hold one **very long transaction**: locking those rows and blocking anything else that touches them.
- Generate a huge amount of **WAL/binlog**, causing **replication lag** on replicas and possibly filling the disk.
- In PostgreSQL, leave millions of dead tuples for `VACUUM`; in MySQL InnoDB, bloat the undo log.
- Roll back everything if it fails halfway, wasting all that time.

The fix: delete in small batches, each in its own short transaction.
:::

### Delete in batches, one transaction per batch

```mermaid
flowchart TD
  S[Job starts, acquires the lock] --> Q[Fetch up to N matching ids]
  Q --> E{Any rows left?}
  E -- no --> D[Log, emit metrics, release the lock]
  E -- yes --> A[Copy them to the archive table]
  A --> X[Delete those N rows]
  X --> C[Commit the batch transaction]
  C --> P[Short pause to let the DB breathe]
  P --> Q
```

PostgreSQL: archive and delete in **a single statement** (one transaction) with a data-modifying CTE:

```sql
WITH batch AS (
    SELECT id
    FROM products
    WHERE status = 'INACTIVE' AND updated_at < :cutoff
    ORDER BY id
    LIMIT :batchSize
    FOR UPDATE SKIP LOCKED
),
archived AS (
    INSERT INTO products_archive              -- same columns as products + archived_at at the end
    SELECT p.*, now()
    FROM products p
    JOIN batch b ON b.id = p.id
    RETURNING id
)
DELETE FROM products p
USING archived a
WHERE p.id = a.id;
```

MySQL supports `DELETE ... ORDER BY id LIMIT 1000` directly on a single table, so you can do `INSERT INTO ... SELECT ... LIMIT` and then `DELETE` the same IDs in one transaction.

Things to think about:

- **An index** for the filter, e.g. `(status, updated_at)` or a partial index `WHERE status = 'INACTIVE'`. Without one, every batch is a full scan.
- **Batch size**: 500-5000 rows depending on row width; measure each batch and keep it under a few seconds.
- **Foreign keys**: delete children first (`order_items` before `orders`), or only delete a parent when all its children qualify too. Be careful with `ON DELETE CASCADE` on large tables: one parent row can drag tens of thousands of children into the same transaction.
- **Off-peak hours** and a **total time budget**: stop after X minutes and continue next time. Because you delete by condition, resuming anywhere is correct.

### Back up before you delete

:::tradeoff[Backing up before a hard delete: archive table, object storage or DB backups]{level=mid}
A hard delete **can't be undone**. Your options:

| Approach | Pros | Cons |
| --- | --- | --- |
| Archive table in the same DB (archive and delete in one transaction) | Atomic with the delete, easy to restore with SQL | Still uses space in the primary DB |
| Export to object storage (S3, GCS) as Parquet/CSV/JSON first, then delete | Cheap, off the primary DB | Not atomic: confirm the file is fully written and row counts match before deleting |
| Rely on DB backups/PITR | No code | Restoring a handful of rows from a full backup is painful |
:::

Remember that archives are data too: they need a **retention period** and must follow personal-data regulations. Personal data a user asked you to erase may have to be truly deleted rather than archived.

### The large-scale alternative: partitioning

:::tradeoff[Cleaning up old data: DROP PARTITION or batched deletes]{level=senior}
Batched deletes (one short transaction per batch) work on any table but still cost WAL, locks and dead tuples. If the table is partitioned by month (`PARTITION BY RANGE (created_at)`), cleaning up old data is just `DETACH`/`DROP PARTITION`: nearly instant, no dead tuples. Great for logs, events and history; less so for business data whose `INACTIVE` status isn't tied to when the row was created.
:::

### Make it observable

- Log the start, the end, the number of rows archived/deleted and the duration.
- Metrics: `job_last_success_timestamp`, `rows_deleted_total`, duration.
- An alert for "the job hasn't succeeded in 25 hours" (a **dead man's switch**). A failing job at least leaves logs; a job that **never ran** leaves nothing at all.

## Exercises

### The task

The task (paraphrased): finish the pet project, and write a job that runs at **00:00:00 on June 1 every year** to delete `INACTIVE` records from the system's tables.

### Solution

The Spring cron expression: `0 0 0 1 6 *` (sec min hour day month weekday), with `zone = "Asia/Ho_Chi_Minh"`. I checked it: the next runs are 2026-06-01, 2027-06-01, 2028-06-01...

Configuration, so the schedule can change without a rebuild:

```yaml
jobs:
  purge-inactive:
    cron: "0 0 0 1 6 *"
    zone: "Asia/Ho_Chi_Minh"
    retention: P6M          # only delete rows that have been INACTIVE for over 6 months
    batch-size: 1000
    max-duration: PT2H
```

```java
@ConfigurationProperties("jobs.purge-inactive")
public record PurgeProperties(String cron, String zone, Period retention,
                              int batchSize, Duration maxDuration) {}
```

Each table is described by a `PurgeTarget`; list order is deletion order (children before parents):

```java
public record PurgeTarget(String table, String archiveTable) {}

@Configuration
@EnableConfigurationProperties(PurgeProperties.class)
class PurgeTargets {
    @Bean
    List<PurgeTarget> purgeTargets() {
        return List.of(
                new PurgeTarget("order_items", "order_items_archive"),
                new PurgeTarget("orders", "orders_archive"),
                new PurgeTarget("products", "products_archive"),
                new PurgeTarget("categories", "categories_archive"));
    }
}
```

The service does the real work, one transaction per batch:

```java
@Service
@Slf4j
public class InactivePurgeService {

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final List<PurgeTarget> targets;
    private final PurgeProperties props;
    private final Clock clock;

    public InactivePurgeService(JdbcTemplate jdbc, PlatformTransactionManager txManager,
                                List<PurgeTarget> targets, PurgeProperties props, Clock clock) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(txManager);
        this.targets = targets;
        this.props = props;
        this.clock = clock;
    }

    public void purgeAll() {
        Instant deadline = clock.instant().plus(props.maxDuration());
        OffsetDateTime cutoff = OffsetDateTime.now(clock).minus(props.retention());

        for (PurgeTarget target : targets) {
            long total = 0;
            int deleted;
            do {
                if (clock.instant().isAfter(deadline)) {
                    log.warn("Purge stopped at {} (time budget used up), {} rows so far", target.table(), total);
                    return;                                   // next run continues, since we delete by condition
                }
                deleted = tx.execute(status -> purgeBatch(target, cutoff));
                total += deleted;
            } while (deleted == props.batchSize());
            log.info("Purged {} rows from {}", total, target.table());
        }
    }

    private int purgeBatch(PurgeTarget t, OffsetDateTime cutoff) {
        // Table names come from internal config (never user input), so string formatting is fine here
        String sql = """
                WITH batch AS (
                    SELECT id FROM %1$s
                    WHERE status = 'INACTIVE' AND updated_at < ?
                    ORDER BY id
                    LIMIT ?
                    FOR UPDATE SKIP LOCKED
                ),
                archived AS (
                    INSERT INTO %2$s
                    SELECT src.*, now() FROM %1$s src JOIN batch b ON b.id = src.id
                    RETURNING id
                )
                DELETE FROM %1$s src USING archived a WHERE src.id = a.id
                """.formatted(t.table(), t.archiveTable());
        return jdbc.update(sql, cutoff, props.batchSize());
    }
}
```

The job only handles scheduling and the lock:

```java
@Component
@Slf4j
class InactivePurgeJob {
    private final InactivePurgeService service;

    InactivePurgeJob(InactivePurgeService service) {
        this.service = service;
    }

    @Scheduled(cron = "${jobs.purge-inactive.cron}", zone = "${jobs.purge-inactive.zone}")
    @SchedulerLock(name = "purge-inactive", lockAtMostFor = "PT3H", lockAtLeastFor = "PT1M")
    void run() {
        long start = System.nanoTime();
        log.info("purge-inactive started");
        try {
            service.purgeAll();
            log.info("purge-inactive finished in {} ms", (System.nanoTime() - start) / 1_000_000);
        } catch (RuntimeException e) {
            log.error("purge-inactive failed", e);   // + metric/alert
            throw e;
        }
    }
}
```

Why these choices:

- **`lockAtMostFor` (3h) is longer than `max-duration` (2h)** so the lock can't expire while the job is still running.
- **Delete by condition, in batches**: safe to rerun any number of times (idempotent), fine to stop halfway.
- **Archive and delete in the same transaction**: no row is ever deleted without being backed up first.

:::tradeoff[A once-a-year job or a nightly job with a data-driven condition]{level=mid}
**A warning about "once a year"** (e.g. a job that purges `INACTIVE` rows at 00:00 on June 1): `@Scheduled` doesn't catch up on missed runs, so if the app is mid-deploy on the night of May 31, you wait another 12 months. I'd suggest running **nightly** (`0 0 2 * * *`) with the same "INACTIVE for over 6 months" condition: small deletes each time, steady load, and a missed night is caught up the next. If the business really needs June 1, that's a question to clarify with whoever wrote the requirement (why June 1? is there a regulation behind it?).
:::

Suggested test: Testcontainers PostgreSQL; insert `ACTIVE`, recent `INACTIVE` and old `INACTIVE` rows; inject a fixed `Clock`; run `purgeAll()` with `batchSize = 2`; assert only the old `INACTIVE` rows disappear from the main table and show up in the archive; run it again and assert nothing changes.

## Interview questions

### Junior

:::interview[What is a cron job? Give a few backend examples.]{level=junior}
A task that runs on a recurring schedule or at a specific time. Examples: cleaning up old data, sending summary emails, end-of-day payment reconciliation, refreshing caches, expiring unpaid orders.
:::

:::interview[How many fields does a Spring cron expression have?]{level=junior}
Six: second, minute, hour, day of month, month, day of week. No year field (unlike Quartz), and one more field (seconds) than the 5-field Unix crontab.
:::

:::interview[What's the difference between `fixedRate` and `fixedDelay`?]{level=junior}
`fixedRate` measures the interval between starts; `fixedDelay` measures from the end of one run to the start of the next. With the default scheduler neither overlaps; a late fixed-rate run starts immediately after the previous one finishes.
:::

:::interview[What does `0 0/15 9-17 * * MON-FRI` mean?]{level=junior}
Every 15 minutes (minutes 0, 15, 30, 45) from 9:00 to 17:45, Monday through Friday.
:::

### Mid

:::interview[Why can one slow job delay all the others?]{level=mid}
Spring Boot's default scheduler has a single thread shared by every `@Scheduled` method. Increase `spring.task.scheduling.pool.size`, or have heavy jobs hand off work to their own executor.
:::

:::interview[Which day is day-of-week `1`?]{level=mid}
It depends: Monday in Spring and Unix, Sunday in Quartz. That's why you should use names (`MON`) instead of numbers.
:::

:::interview[What happens when a `@Scheduled` method throws?]{level=mid}
For repeating tasks, the default ErrorHandler logs and swallows the exception and the next run still happens. You need your own logging, metrics and alerts, or the job can fail silently for a long time.
:::

:::interview[If the app is down when a job should fire, does Spring catch up?]{level=mid}
No. `@Scheduled` keeps no state; a missed fire time is simply gone. For catch-up, use Quartz (misfire policies) or design the job to run frequently with a data-driven condition so it catches up on its own.
:::

### Senior

:::interview[You deploy 3 instances. How many times does a `@Scheduled` job run, and what do you do about it?]{level=senior}
Three times, once per instance. Use a distributed lock (ShedLock on a DB or Redis) so only one instance runs it; or a Quartz cluster, a Kubernetes CronJob with `concurrencyPolicy: Forbid`, or a dedicated worker. Even with a lock, the job must be idempotent, because locks can expire and people run jobs by hand.
:::

:::interview[How would you delete 50 million old rows from a live production table?]{level=senior}
Not with a single DELETE. Index the filter; delete in small batches, each in a short transaction, archiving in the same transaction before deleting; pause between batches and watch replication lag; run off-peak with a time budget. Long term, partition by time so cleanup becomes DROP PARTITION.
:::

:::interview[How do you choose ShedLock's `lockAtMostFor`?]{level=senior}
It must be longer than the job's longest possible runtime, or the lock expires mid-run and another instance starts in parallel. But not absurdly long, because if a pod dies the job is blocked until the lock expires. Pair it with a time budget inside the job itself.
:::

:::interview[How do time zones and DST affect cron jobs?]{level=senior}
Cron is evaluated in `zone`, which defaults to the JVM time zone (usually UTC in containers), so set it explicitly. In DST time zones, a fire time inside the skipped hour doesn't run, and one inside the repeated hour can run twice. Avoid the transition window, use UTC, and keep jobs idempotent.
:::

:::interview[When would you move off `@Scheduled` to something else?]{level=senior}
When you need catch-up runs, schedules that change at runtime, a history of each execution, controlled retries, distributing work across workers, or multi-step workflows. Then consider a Quartz cluster, db-scheduler/JobRunr, Kubernetes CronJobs, or Temporal/Airflow.
:::

## Useful phrases for interviews

- "Spring's cron has six fields starting with seconds, and unlike Quartz it has no year field."
- "I always use weekday names instead of numbers, because Quartz counts Sunday as one."
- "By default every scheduled method shares a single thread, so one slow job can starve the rest."
- "With multiple replicas, I put a ShedLock on the job and still make it idempotent."
- "I'd never delete millions of rows in one statement; I'd archive and delete in small batches, each in its own transaction."
- "Spring's scheduler doesn't catch up on missed runs, so I prefer jobs that run often with a data-driven condition."
- "I set the zone explicitly, because containers usually run in UTC."
- "We alert when the job hasn't reported success in a while, because a job that never runs doesn't log anything."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
