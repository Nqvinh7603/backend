---
title: "Cron jobs: cron expressions and @Scheduled in Spring Boot"
description: "How Unix, Spring and Quartz cron syntax differ, fixedRate vs fixedDelay, and the traps in @Scheduled: one shared thread, swallowed exceptions, no catch-up, multiple instances with ShedLock, time zones and DST."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [cron-expression, scheduled, shedlock, quartz, idempotency]
---

> **Cron jobs** series: **1. Cron expressions and @Scheduled** · [2. Deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan)

Cleaning up old data, a morning summary email, end-of-day reconciliation, refreshing caches: all of it has to **run on a schedule**. This post helps you write correct cron expressions for Unix, Spring and Quartz and avoid the traps `@Scheduled` springs on you in production. [Part 2](/en/posts/xoa-du-lieu-cu-an-toan) solves the cleanup problem end to end: deleting millions of rows in batches, backing up before deleting, partitioning.

:::summary
- Three cron dialects: Unix has 5 fields, Spring 6 (adds seconds, **no year**), Quartz 6-7 and numbers **Sunday as 1**.
- Use weekday names (`MON`, `FRI`), not numbers: `5L` means different days in Spring and Quartz.
- `fixedRate` measures between starts, `fixedDelay` from the end of the previous run; by default **neither overlaps**.
- By default every `@Scheduled` shares **one thread**, exceptions are logged and swallowed, and a missed fire time is **lost**, not caught up.
- Trap #1: 3 pods run the job 3 times. Use ShedLock (or a Quartz cluster, a Kubernetes CronJob) and keep the job **idempotent** anyway.
- Always set `zone`; with DST a 02:30 job can be skipped or run twice.

**Picture it:** `@Scheduled` is an alarm clock: it won't ring again for a time you missed, and put one in each of three rooms and all three ring.
:::

::::sheet
### What a cron job is
A **cron job** is a task that runs **on a schedule** or at a set time: cleaning old data, morning emails, end-of-day reconciliation. The name comes from Unix's `cron` daemon.

- Hard-delete rows `INACTIVE` for over X months
- Send a report at 7 a.m. Monday to Friday
- Delete expired refresh tokens every night

### Three cron dialects
There is no single cron standard, so expressions **don't copy** between systems. Use **day names** (`MON`, `FRI`), not numbers.

| | Unix | Spring | Quartz |
| --- | --- | --- | --- |
| Fields | 5 | 6, with seconds | 6–7, with year |
| Numeric weekday | 0–7, 0 = Sun | 0–7, 1 = MON | 1–7, 1 = Sun |
| Day + weekday | OR | AND | Not allowed |

### Scheduling with @Scheduled
Enable `@EnableScheduling` and put `@Scheduled` on a no-arg `void` method. **`fixedRate`** measures between starts, **`fixedDelay`** from the end of the previous run.

```java
@Scheduled(fixedRate = 60_000)
void refreshRates() { ... }

@Scheduled(cron = "0 0 7 * * MON-FRI",
           zone = "Asia/Ho_Chi_Minh")
void sendDailySummary() { ... }
```

### Running on several pods
`@Scheduled` knows nothing about clusters: 3 pods run the job 3 times. **ShedLock** uses a DB row as a lock; whichever pod grabs it runs the job.

```mermaid
sequenceDiagram
  participant A as Pod A
  participant B as Pod B
  participant L as shedlock table
  A->>L: UPDATE lock_until, if lock expired
  L-->>A: 1 row: run the job
  B->>L: same UPDATE
  L-->>B: 0 rows: skip
```

### Default traps of @Scheduled
`@Scheduled` is simple but **keeps no state**. You handle threads, error monitoring, idempotency and time zones yourself.

- All jobs share **one thread**: raise `pool.size`
- Exceptions are logged and swallowed: add metrics, alerts
- Missed runs are lost, never caught up
- DST: a 02:30 job is skipped or runs twice

### Remember
- `5L` is Friday in Spring, Thursday in Quartz.
- Always set `zone`; don't rely on the JVM time zone.
- `lockAtMostFor` must exceed the real run time.
- Delete by condition, not by a precomputed id list.
### Interview points
- `fixedRate` vs `fixedDelay`? → fixedRate from start, fixedDelay from end.
- Job runs on every pod? → ShedLock, Quartz cluster or Kubernetes CronJob.
- With a lock, still need idempotency? → Yes: locks expire, retries, manual runs.
### Common mistakes
- Pasting a 6-field Spring expression into crontab.guru.
- A heavy job hogs the only thread; the per-minute job waits 40 minutes.
- Enabling virtual threads and assuming `fixedRate` still never overlaps.
::::

## 1. The problem

**Key idea:** we need a periodic job that backs up and then hard-deletes rows that have been `INACTIVE` for more than X months.

A **soft delete** only sets `status` to `INACTIVE` instead of removing the row, so the data stays in the database forever: bigger indexes, slower queries, longer backups, more storage.

## 2. What a cron job is

**Key idea:** a task that runs **periodically** or **at a specific time**; the name comes from `cron`, the Unix scheduling daemon (a background process).

Use it for backups, emails, data syncs and cleanup (removing files orphaned when the transaction rolls back after the write, or purging expired refresh tokens nightly, see [rotating refresh tokens](/en/posts/refresh-token-xoay-vong-va-phan-quyen-spring)).

## 3. Cron expressions

**Key idea:** Unix, Spring and Quartz differ in the number of fields, how they number weekdays and how they combine day-of-month with day-of-week, so expressions don't copy between them.

### Three different "dialects"

| | Unix crontab / Kubernetes CronJob | Spring `CronExpression` (5.3+) | Quartz |
| --- | --- | --- | --- |
| Number of fields | **5** | **6**, seconds first | **6 or 7**, optional year last |
| Numeric day-of-week | 0-7 (0 and 7 = Sun) | 0-7 (0 and 7 = Sun), 1 = MON | **1-7 (1 = Sun)**, 2 = MON |
| Day-of-month + day-of-week | **OR** (either matches) | **AND** (both must match) | Not allowed |

:::pitfall[Cron expressions aren't portable between Unix, Spring and Quartz]{level=mid}
| Trap | Example |
| --- | --- |
| Same number, different day | `5L`: last Friday of the month in Spring, last **Thursday** in Quartz. Use **names** (`MON`, `FRI`, `SAT`) |
| Single-dialect tools | crontab.guru only understands 5-field Unix syntax; Cronmaker produces Quartz syntax |
| Day + weekday | Spring's `0 0 0 13 * FRI`: **Friday the 13th**; Unix's `0 0 13 * 5`: every 13th **and** every Friday |
:::

::::deep[Field order, the `?`, `L`, `W`, `#` characters, macros and Spring's field table]
| | Unix | Spring | Quartz |
| --- | --- | --- | --- |
| Year field | No | **No** | Yes (optional) |
| Order | min hour day month weekday | **sec** min hour day month weekday | sec min hour day month weekday [year] |
| `?` | No | Yes (treated like `*`) | **Required** in exactly one of the two day fields |
| `L`, `W`, `#` | No (standard cron) | **Yes** (since Spring 5.3) | Yes |
| Macros like `@daily`, `@hourly` | Yes (+ `@reboot`) | Yes (`@yearly`, `@monthly`, `@weekly`, `@daily`, `@midnight`, `@hourly`) | No |

crontab.guru only understands 5-field Unix syntax: paste a 6-field Spring expression in and you get the wrong answer. Spring's `0 0 0 13 * FRI` fires at midnight.

Spring's fields:

| Position | Field | Values |
| --- | --- | --- |
| 1 | second | 0-59 |
| 2 | minute | 0-59 |
| 3 | hour | 0-23 |
| 4 | day-of-month | 1-31 |
| 5 | month | 1-12 or `JAN`-`DEC` |
| 6 | day-of-week | 0-7 (0 and 7 are Sunday) or `SUN`-`SAT` |

Common misconception: the format is often given as `[second] minute hour day-of-month month day-of-week [year]` with day-of-week 0-6 (0 = Sunday), which mixes the three dialects. Spring: seconds are always there, **no year**, day-of-week takes 0-7. Quartz: 1-7, with 1 being Sunday.
::::

### Special characters

| Character | Meaning | Example (Spring) |
| --- | --- | --- |
| `*` | every value | `*` in the hour field: every hour |
| `-` | range | `9-17` in the hour field: 9 through 17, inclusive |
| `,` | list | `MON,WED,FRI` |
| `/` | increment: `start/step` | `5/15` in the minute field: minutes 5, 20, 35, 50 |
| `?` | "don't care", only in the day fields | `0 0 0 15 5 ?`: midnight on May 15, any weekday |
| `L`, `W`, `#` | last day, nearest weekday, nth weekday | `L`, `10W`, `SAT#3` |

::::deep[The L, W and # characters and their edge cases]
| Character | Meaning | Example (Spring) |
| --- | --- | --- |
| `L` in day-of-month | last day of the month | `L`: Jan 31, Feb 28 (non-leap year)... |
| `L-n` | n days before the last day of the month | `L-3`: the **28th** in a 31-day month |
| `nL` in day-of-week | the last given weekday of the month | `FRIL` or `5L`: last Friday of the month |
| `nW` | nearest weekday (Mon-Fri) to day n, **never crossing into another month** | `10W` |
| `LW` | last weekday of the month | |
| `d#n` | the nth occurrence of weekday d in the month | `SAT#3`: third Saturday of the month |

:::til[`nW` in cron never crosses into another month]
`nW` (Spring 5.3+, Quartz) is the weekday (Mon-Fri) nearest to day n. For `10W`:

- The 10th is a weekday: run on the 10th.
- The 10th is a Saturday: run on Friday the 9th.
- The 10th is a Sunday: run on Monday the 11th.
- Edge case: for `1W`, if the 1st is a Saturday it runs on **Monday the 3rd**, not on the last day of the previous month.
:::

How `#` works: `6#3` (Spring) or `SAT#3` is the third Saturday of the month. `FRI#5` only fires in months that have five Fridays; other months are skipped.

:::til[A bare `L` in day-of-week: an error in Spring, Saturday in Quartz]
A bare `L` in the day-of-week field is **invalid** in Spring ("No day-of-week before 'L'"). In Quartz it means Saturday. In Spring you name the weekday, e.g. `FRIL` or `5L` for the last Friday of the month.
:::

On how trustworthy these tables are: I ran every expression through Spring 6.2's `CronExpression.parse(...).next(...)`.
::::

### Verified examples (Spring)

Common ones: `0 0 0 * * *` (midnight every day), `0 0/5 * * * *` (every 5 minutes), `0 0 12 * * MON-FRI` (12:00 Mon-Fri), `0 0 0 1 * *` (the 1st of every month). `-` **disables** the job.

::::deep[20 verified expressions and the common broken ones]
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
A few commonly seen examples **don't work in Spring**:

- `0 0 0 1 * ? 2024` and `0 0 0 1 1 ? 2024` have a year field (Quartz syntax): Spring fails with "Cron expression must consist of 6 fields". If you need a year restriction, check the year in code.
- `0 0 0 1-5 * * ?` has 7 fields and is wrong in both Spring and Quartz. The correct form is `0 0 0 1-5 * ?` (or `0 0 0 1-5 * *` in Spring).
- `0 0 0 10W * *` works in Spring but is **invalid in Quartz**, which requires `?` in the day-of-week field once day-of-month is set.
- The examples that use numbers for weekdays (`2#2`, `1#3`, `6#3`, `5L`) only mean what they say in Spring; in Quartz they're off by one day.
:::
::::

## 4. `@Scheduled` in Spring Boot

**Key idea:** turn on `@EnableScheduling`, put `@Scheduled` on a `void`, no-argument method of a bean, and pick the schedule with `fixedRate`, `fixedDelay` or `cron`.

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

::::deep[All the @Scheduled attributes]
| Attribute | Meaning |
| --- | --- |
| `fixedRate` | Interval between run **starts** |
| `fixedDelay` | Pause measured from when the previous run **finished** |
| `initialDelay` | How long to wait before the first run |
| `cron` | Schedule by cron expression (6 fields) |
| `zone` | Time zone used to evaluate the cron; defaults to the server's time zone |
| `timeUnit` | Unit for numeric values (milliseconds by default) |
| `fixedRateString`, `fixedDelayString`... | String variants supporting `${...}` placeholders and ISO-8601 (`PT30S`) |
::::

### A correction about `fixedRate`

:::pitfall[`fixedRate` runs don't overlap with the default scheduler]{level=mid}
"`fixedRate` reruns **regardless** of whether the previous run has finished" is **wrong**:

| Setup | Overlaps? |
| --- | --- |
| Default (`ThreadPoolTaskScheduler`) | No: `fixedRate` just starts late, `cron` **skips** missed fire times |
| Method also `@Async` | **Yes** |
| Virtual threads (`spring.threads.virtual.enabled=true`, Boot 3.2+) | **Yes** for `fixedRate`, `cron`; `fixedDelay` stays sequential |
:::

::::deep[Why fixedRate and cron don't overlap, and when they do]
- Spring Boot uses `ThreadPoolTaskScheduler` (backed by `ScheduledThreadPoolExecutor`) by default. Executions of the **same** fixed-rate task **never run concurrently**: if a run takes longer than the period, the next one starts right after the previous one finishes.
- For `cron`, Spring computes the next fire time **after the current run finishes**, so fire times missed while the job was running are skipped.
- `@Async`: the scheduler hands the work to another executor and considers it "done".
- Virtual threads: Boot switches to `SimpleAsyncTaskScheduler`, which runs each fixed-rate or cron execution on **a new thread**.
::::

## 5. `@Scheduled` traps

**Key idea:** `@Scheduled` keeps no state and knows nothing about clusters; threads, errors, duplicate runs and time zones are on you.

### There's only one thread

:::pitfall[All `@Scheduled` jobs share one thread by default]{level=mid}
By default `spring.task.scheduling.pool.size=1`: a cleanup job that takes 40 minutes makes the every-minute OTP expiry job wait 40 minutes.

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

Heavy jobs should hand off to a dedicated, bounded executor; the scheduler only keeps time.
:::

### Exceptions don't stop the job, but they're easy to miss

:::pitfall[Exceptions in `@Scheduled` are logged and swallowed, so jobs fail silently]{level=mid}
The default `ErrorHandler` **logs and swallows** exceptions; the next run still happens, so without alerts a job can fail silently for weeks. Catch errors at the job boundary, log with context and emit metrics (since Spring 6.1, `@Scheduled` methods get Micrometer observations automatically).
:::

### No catch-up

If the app is being deployed, or is down, exactly at 00:00, that run is **lost**; a job that runs **once a year** ([the part 2 exercise](/en/posts/xoa-du-lieu-cu-an-toan#5-exercises)) waits another year. The fix: run often + a data-driven condition ([part 2](/en/posts/xoa-du-lieu-cu-an-toan)).

### Running on several instances

:::pitfall[`@Scheduled` runs on every instance, so 3 pods means 3 runs]{level=senior}
With 3 pods the job runs **3 times** at once: emails go out three times, reconciliation writes duplicates, deletes fight each other for locks.
:::

**ShedLock** uses a row in the database (or Redis, ZooKeeper) as a lock: the pod that manages to update it runs, the others skip.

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

| Setting | How to set it |
| --- | --- |
| `lockAtMostFor` | The lock expires if the pod dies mid-run; must be **longer** than the real runtime, or another pod starts a parallel run |
| `lockAtLeastFor` | Minimum hold time, so a very fast job isn't rerun for the same fire time by a pod whose clock is a few seconds off |

::::deep[ShedLock configuration with JDBC]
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
::::

:::tradeoff[Preventing duplicate runs across instances: ShedLock, Quartz cluster, Kubernetes CronJob]{level=senior}
| Approach | Gain | Cost |
| --- | --- | --- |
| **ShedLock** | Simple, enough for most cases | Only prevents concurrent runs; no catch-up, no work distribution |
| Quartz cluster (JDBC JobStore) | A real distributed scheduler with misfire policies | Heavyweight, many tables |
| Enable on 1 instance only | Nothing extra needed | Single point of failure |
| Kubernetes CronJob | Fully separate from the app, `concurrencyPolicy: Forbid` | Only works when you run on Kubernetes |
| Airflow, Temporal, JobRunr, db-scheduler | Stateful workflows, most powerful | One more system to operate |
:::

ShedLock only handles "one pod runs the job"; to share work across workers or retry each task, use a queue.

::::deep[Duplicate-run approaches in detail, queues and Quartz clusters]
| Approach | Idea | Trade-offs |
| --- | --- | --- |
| **ShedLock** | A lock in DB/Redis/ZooKeeper; whichever instance gets it runs the job | Simple, enough for most cases. It only guarantees "not at the same time"; it isn't a real distributed scheduler (no catch-up, no work distribution) |
| Quartz cluster (JDBC JobStore) | A real distributed scheduler keeping trigger state in the DB | Has misfire policies (catch-up), but heavyweight with many tables |
| Dedicated worker / enable on one instance only | Turn the job on via a property for one deployment | Single point of failure |
| Kubernetes CronJob | The platform runs a container on a schedule | Fully separate from the app; has `concurrencyPolicy: Forbid`, `startingDeadlineSeconds`, `timeZone` |
| External scheduler (Airflow, Temporal, JobRunr, db-scheduler) | Stateful workflows/queues | Most powerful, but one more system to operate |

When you need to share thousands of small tasks across workers, retry each one, or deliver one event to several consumers, use a queue: a job table with `FOR UPDATE SKIP LOCKED` or a message broker. [Message brokers and how to choose one](/en/posts/message-broker-va-cach-chon) compares the two and has the full table-as-queue version (leases, a sweeper, a dead-letter state).

How a Quartz cluster claims triggers through a row lock, handles misfires and splits a large job into chunks is covered in [distributed job scheduling with a Quartz cluster](/en/posts/lap-lich-job-phan-tan-quartz-cluster).
::::

### Idempotency

**Idempotent**: running it twice gives the same result as running it once. Locks still expire, and there are still retries and manual runs:

| Task | Idempotent way |
| --- | --- |
| Delete | By **condition** (`status = 'INACTIVE' AND updated_at < cutoff`), not by "the list of IDs computed yesterday" |
| Write results | Keyed by a natural key (`report_date`) with a UNIQUE constraint or an upsert |
| Notifications | Record a "sent" row keyed by (user, type, date); later runs skip it |

::::deep[A full example: releasing expired seat holds on 4 pods]
Exercise 2 of [Airline booking: holding seats correctly when many people book at once](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi). A job releases expired seat holds every minute on 4 pods, in batches of 1,000 rows with `FOR UPDATE SKIP LOCKED`, so the pods split the work instead of blocking each other. The `status = 'HELD'` condition is re-checked after locking, so no seat is released twice.
::::

### Time zones and daylight saving time

Cron is evaluated in `zone`, which defaults to the JVM's time zone (often UTC in containers): `0 0 0 1 6 *` on a UTC server fires at **7 a.m.** Vietnam time. Always declare `zone = "Asia/Ho_Chi_Minh"` (or `"UTC"`).

:::pitfall[Daylight saving time makes a cron job skip a day or run twice]{level=senior}
Spring cron `0 30 2 * * *` with `zone = "Europe/Berlin"` (which has **DST**):

| Day | 02:30 | Spring |
| --- | --- | --- |
| Spring forward (2:00 jumps to 3:00) | Doesn't exist | **Skips** that day |
| Fall back (3:00 goes back to 2:00) | Happens twice | Returns **both** times, the job **runs twice** |

`Asia/Ho_Chi_Minh` has no DST. If you serve several countries, avoid 01:00–03:00 local time or use UTC.
:::

::::deep[Time zones of the JVM, the OS and the container]
Don't rely on the JVM time zone. In DST time zones, keep jobs idempotent anyway.

Why the JVM, the OS and the container can each carry a different time zone, and how DST makes a day 23 or 25 hours long: [Dates and times in the backend](/en/posts/datetime-timezone-cho-backend).
::::

### Make it testable

Move the logic into a service so you don't wait for the clock; inject `Clock` instead of calling `LocalDateTime.now()` to test the "older than 6 months" condition; and unit test the cron expression itself:

```java
@Test
void purgeRunsAtMidnightOnJuneFirst() {
    CronExpression cron = CronExpression.parse("0 0 0 1 6 *");
    LocalDateTime next = cron.next(LocalDateTime.of(2026, 6, 1, 0, 0, 1));
    assertThat(next).isEqualTo(LocalDateTime.of(2027, 6, 1, 0, 0));
}
```

## Remember

- [ ] Use weekday names, because `5L` is off by a day between Spring and Quartz.
- [ ] `fixedRate` only overlaps with `@Async` or virtual threads.
- [ ] Four default traps: one thread, swallowed exceptions, no catch-up, running on every instance.
- [ ] `lockAtMostFor` longer than the real runtime; keep the job idempotent even with a lock.
- [ ] Always set `zone`; DST makes a 02:30 job skip or run twice.
- [ ] Unit test cron expressions with `CronExpression.next`.

## Useful phrases for interviews

- "Spring's cron has six fields starting with seconds, and unlike Quartz it has no year field."
- "I always use weekday names instead of numbers, because Quartz counts Sunday as one."
- "By default every scheduled method shares a single thread, so one slow job can starve the rest."
- "With multiple replicas, I put a ShedLock on the job and still make it idempotent."
- "Spring's scheduler doesn't catch up on missed runs, so I prefer jobs that run often with a data-driven condition."
- "I set the zone explicitly, because containers usually run in UTC."
- "`fixedRate` is measured from the start of each run and `fixedDelay` from the end, and with the default scheduler neither one overlaps."
- "I unit test the cron expression itself with `CronExpression.next` instead of waiting for the clock."
