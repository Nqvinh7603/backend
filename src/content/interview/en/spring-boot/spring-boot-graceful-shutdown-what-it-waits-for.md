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

The web server **stops accepting new requests** and waits for running ones up to **`timeout-per-shutdown-phase`** (30 seconds). Since Spring 6.1 (Boot 3.2), **running** `@Async` and `@Scheduled` tasks are waited for too; **queued tasks are dropped**.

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

## 1. In what order does it stop?

Like a restaurant closing: lock the door first, serve the guests already seated, then turn off the kitchen and send staff home.

- `SmartLifecycle` beans stop by phase: Kafka listeners, then **the web server**, then executors.
- Requests past `spring.lifecycle.timeout-per-shutdown-phase` are **cut** and shutdown carries on.
- Only then are beans destroyed: background work still running is interrupted, queues are cleared, the DB pool closes.

Since Spring Boot 3.4 graceful is the **default**; older versions need `server.shutdown=graceful`.

## 2. What is not waited for?

Before Spring 6.1, background tasks are interrupted at once.

| Work | Default | Config |
|---|---|---|
| HTTP request | waits up to the timeout | `server.shutdown=graceful` |
| `@Async` | running tasks wait up to the timeout; the queue is dropped | to run the queue too: `spring.task.execution.shutdown.await-termination=true` + `await-termination-period` |
| `@Scheduled` | same as `@Async` | `spring.task.scheduling.shutdown.await-termination=true` |
| Hand-made `new Thread()` | killed when the JVM exits | use a Spring-managed executor |

## 3. The total must fit the platform

Kubernetes waits `terminationGracePeriodSeconds` (30 seconds by default), then sends **SIGKILL**. A 30-second graceful phase plus a 10-second `preStop` goes over: the pod is killed halfway (exit 137). Set the grace period above the sum of the steps.

## Follow-up questions

- **A request longer than the timeout, like a 2-minute export?** Move it to a background job with a status the client polls; don't raise the timeout to minutes.
- **How do you verify it?** Run steady load, send `kill -TERM`, and the error count must be 0.
- **Trap:** "Graceful means all running work finishes." It only waits up to the timeout, and queued tasks are dropped.
