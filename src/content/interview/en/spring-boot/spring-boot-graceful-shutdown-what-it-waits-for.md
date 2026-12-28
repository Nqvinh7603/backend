---
title: "With `server.shutdown=graceful` on, what does Spring Boot wait for on SIGTERM, and what still gets cut off?"
level: mid
access: pro
order: 550
subtopic: jobs-ops
tier: extended
tags: [graceful-shutdown, lifecycle, async, deploy]
posts: [graceful-shutdown-spring-boot-khong-rot-request, spring-boot-auto-configuration-va-vong-doi]
related: [zero-downtime-rolling-update-graceful-shutdown, kubernetes-readiness-liveness-probes, spring-scheduled-pitfalls-thread-pool, executorservice-thread-pool-basics]
quiz:
  question: "Spring Boot 3.2+, default config. On SIGTERM the `@Async` pool has 1 running task and 50 queued. What happens?"
  options:
    - "Spring waits for all 51 tasks to finish before stopping"
    - "The running task gets the phase timeout; tasks still queued when beans are destroyed are dropped"
    - "All 51 are interrupted at once, because graceful only waits for HTTP requests"
    - "Spring refuses to stop until the `@Async` queue is empty"
  answer: 1
  why: "Since Spring 6.1 executors stop in a lifecycle phase: running tasks get the phase timeout, then they are interrupted and the queue is cleared. To run the queue too, set `spring.task.execution.shutdown.await-termination=true` and a wait period."
  wrong:
    - "By default only the running task is waited for. The 50 queued tasks are dropped unless `await-termination` is on."
    - "Since Spring 6.1 executors also stop in a lifecycle phase, so the running task is waited for, not interrupted at once."
    - "Shutdown is always bounded: once `timeout-per-shutdown-phase` passes, Spring moves on without waiting for the queue to empty."
---

## Short answer

The web server stops accepting new requests and waits for running ones up to `timeout-per-shutdown-phase` (30 seconds by default). Since Spring 6.1 (Boot 3.2), running `@Async` and `@Scheduled` tasks are waited for too, while queued tasks are dropped.

```mermaid
flowchart TD
  S["SIGTERM"] --> R["Readiness: REFUSING_TRAFFIC"]
  R --> K["Kafka listeners stop"]
  K --> W["Web server stops accepting,<br/>waits for requests ≤ 30 s"]
  W --> L["Executors:<br/>wait for running work"]
  L --> B["Destroy beans: clear queues,<br/>close DB pool"]
  B --> E["JVM exits"]
```

**3 points to say:**

1. In-flight requests are waited for.
2. Past the timeout, work is still cut.
3. Queued tasks are dropped.

## 1. Stop order: Kafka, web server, executors, then the DB pool

When SIGTERM arrives, the app is handling two requests: one needs 5 more seconds, the other 40. Kafka listeners stop first, then the web server stops accepting new requests. The 5-second request gets its normal response. The 40-second one passes the 30-second mark and is cut.

Next the executors wait for their running tasks. The DB pool closes last, when beans are destroyed, so the work before it still has connections to use.

Since Spring Boot 3.4 graceful is the default. Older versions need `server.shutdown=graceful`.

## 2. How long shutdown waits for each kind of work by default

| Work | Default | Config |
|---|---|---|
| HTTP request | waits up to the timeout | `server.shutdown=graceful` |
| `@Async` | waits for running tasks up to the timeout; drops the queue | `spring.task.execution.shutdown.await-termination=true` and `await-termination-period` to run the queue too |
| `@Scheduled` | same as `@Async` | `spring.task.scheduling.shutdown.await-termination=true` |
| Hand-made `new Thread()` | not waited for | move it to a Spring-managed executor |

Store work you can't afford to lose in the DB or a message broker.

## 3. The Kubernetes grace period must exceed the total shutdown time

Kubernetes waits `terminationGracePeriodSeconds`, 30 seconds by default, then sends SIGKILL. Time spent in `preStop` counts too. A 10-second `preStop` plus a 30-second graceful phase is 40 seconds, so the pod may be killed halfway with exit code 137. Here you need more than 40 seconds, plus the time executors may wait.

## Follow-up questions

- **A request longer than the timeout, like a 2-minute export?** Move it to a background job with a status the client can poll; don't raise the timeout to minutes.
- **How do you verify it?** Run steady load, send `kill -TERM`, and the error count must be 0.
- **Trap:** If you send email with `@Async` and trust graceful shutdown to cover it, every deploy can lose the emails still in the queue.
