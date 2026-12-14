---
title: "With `server.shutdown=graceful` on, what does Spring Boot wait for on SIGTERM, and what still gets cut off?"
level: mid
access: pro
order: 550
subtopic: jobs-ops
tags: [graceful-shutdown, lifecycle, async, deploy]
posts: [graceful-shutdown-spring-boot-khong-rot-request, spring-boot-auto-configuration-va-vong-doi]
related: [zero-downtime-rolling-update-graceful-shutdown, kubernetes-readiness-liveness-probes, spring-scheduled-pitfalls-thread-pool, executorservice-thread-pool-basics]
quiz:
  question: "Graceful shutdown is on. On SIGTERM an `@Async` task sending an email is halfway done. What happens by default?"
  options:
    - "Spring waits for the task, because graceful applies to every thread"
    - "The task is cut off: graceful only waits for HTTP requests; the executor needs await-termination of its own"
    - "The task moves to another pod and continues"
    - "Spring refuses to stop until the `@Async` queue is empty"
  answer: 1
  why: "`server.shutdown=graceful` only covers the web server. The `@Async` executor does not wait by default; set `spring.task.execution.shutdown.await-termination=true` and a wait period."
---

## Short answer

Graceful shutdown only covers **in-flight HTTP requests**: the web server **stops accepting new ones** and waits for running ones up to **`timeout-per-shutdown-phase`** (30 seconds by default). `@Async` and `@Scheduled` work is **not waited for** unless configured.

```mermaid
flowchart TD
  S["SIGTERM"] --> R["Readiness: REFUSING_TRAFFIC"]
  R --> W["Web server stops accepting,<br/>waits for requests ≤ 30 s"]
  W --> L["Stop Kafka listeners,<br/>scheduler"]
  L --> B["Destroy beans: executors,<br/>DB pool"]
  B --> E["JVM exits"]
```

**3 points to say:**

1. Graceful only applies to the web server.
2. Past the timeout, requests are still cut.
3. Executors need their own wait setting.

## 1. In what order does it stop?

Like a restaurant closing: lock the door first, serve the guests already seated, then turn off the kitchen and send staff home.

- Spring closes the context: `SmartLifecycle` beans stop by phase, the web server **first**.
- Requests past `spring.lifecycle.timeout-per-shutdown-phase` are **cut** and shutdown carries on.
- Only then are beans destroyed: the DB pool closes, and background work still running fails.

Since Spring Boot 3.4 graceful is the **default**; older versions need `server.shutdown=graceful`.

## 2. What is not waited for?

| Work in progress | Default | Config |
|---|---|---|
| HTTP request | waits up to the timeout | `server.shutdown=graceful` |
| `@Async` | cut off | `spring.task.execution.shutdown.await-termination=true` + `await-termination-period` |
| `@Scheduled` | cut off | `spring.task.scheduling.shutdown.await-termination=true` |
| Hand-made `new Thread()` | killed when the JVM exits | use a Spring-managed executor |

## 3. The total must fit the platform

Kubernetes waits `terminationGracePeriodSeconds` (30 seconds by default), then sends **SIGKILL**. A 30-second graceful phase plus a 10-second `preStop` goes over: the pod is killed halfway (exit 137). Set the grace period above the sum of the steps.

## Follow-up questions

- **A request longer than the timeout, like a 2-minute export?** Move it to a background job with a status the client polls; don't raise the timeout to minutes.
- **How do you verify it?** Run steady load, send `kill -TERM`, and the error count must be 0.
- **Trap:** "Graceful means all running work finishes." It only waits for HTTP, and only up to the timeout.
