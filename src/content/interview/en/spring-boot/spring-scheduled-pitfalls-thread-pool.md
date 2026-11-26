---
title: "What are the common @Scheduled pitfalls: slow jobs delaying others, exceptions, missed runs and timezones?"
level: mid
access: pro
order: 240
tags: [scheduling, thread-pool, timezone]
posts: [cron-job]
related: [spring-scheduled-cron-fixedrate-fixeddelay, distributed-scheduled-jobs-quartz-shedlock, micrometer-metrics-cardinality-alerting]
---

## Short answer

By default Spring Boot uses a scheduler with a pool of **1 thread**, so one slow job blocks all the others. An exception in a `@Scheduled` method is logged and ignored and the next run still fires, so failures can repeat silently. Spring does not catch up on runs missed while the app was down or deploying. Cron uses the JVM timezone unless you set `zone`, and daylight saving time (DST) can skip a run or run it twice.

## Deep dive

**Thread pool:** raise `spring.task.scheduling.pool.size=5`, or have heavy jobs hand work to a separate executor (`@Async` or a `TaskExecutor`) so the scheduler thread only kicks things off. With Java 21 and `spring.threads.virtual.enabled=true`, Boot uses a scheduler that spawns a virtual thread per run.

**Exceptions:** wrap the logic in try/catch with logging, increment an error metric, or configure an `ErrorHandler` on the scheduler. Never let a job die quietly.

**Catch-up:** `@Scheduled` lives only in memory. If a business job (end-of-day reconciliation) must run exactly once per period, make it **state-driven** rather than time-driven: store `last_processed_date` in the DB and on each run process every missing period. A missed run is then caught up automatically by the next one.

**Timezone and DST:** in DST regions, `0 30 2 * * *` may not run on the spring-forward day (2:30 doesn't exist) or run twice on fall-back. Vietnam has no DST, but systems serving foreign customers do. Set `zone` explicitly, avoid scheduling in the 1–3 a.m. window in DST zones, and make jobs idempotent.

**When to drop `@Scheduled`:** user-defined dynamic schedules, catch-up, run history, retries, multi-node distribution with load balancing: use Quartz (JDBC job store, clustering), JobRunr, db-scheduler, or a Kubernetes CronJob for standalone batch.

## Tips & follow-ups

- Follow-up: do two different jobs run in parallel? Only if the pool is larger than 1.
- Scoring point: always record `duration` and `last_success` per job as metrics.
- Long jobs need checkpoints so they can resume after being killed midway.
- **Common misconception:** "each `@Scheduled` method gets its own thread". By default they all share one.
