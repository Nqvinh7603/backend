---
title: "Graceful shutdown in Spring Boot: deploys that drop no requests"
description: "A few 502s on every deploy? Usually the app stops while requests are still running, or the load balancer still sends requests to a pod that is shutting down. Graceful shutdown in Spring Boot, preStop and the grace period on Kubernetes, Docker Compose, background work, and how to prove the error count is zero."
date: 2026-12-15
area: spring
level: mid
access: free
kind: practice
series: backend-advanced
tags: [spring-boot, graceful-shutdown, kubernetes, docker, zero-downtime, deploy]
---

:::summary
```mermaid
flowchart LR
  A["Removed from the load balancer"] --> B["Wait a few seconds<br/>preStop"]
  B --> C["SIGTERM: stop accepting,<br/>finish requests"]
  C --> D["Stop background work,<br/>close pools"]
  D --> E["Exit before the<br/>grace period"]
```

- The app must **finish in-flight requests** before exiting: `server.shutdown=graceful`.
- The load balancer needs **a few seconds** to stop sending new requests: a `preStop` sleep.
- The total must stay **under the grace period**, or the app gets SIGKILL.
- `@Async` and `@Scheduled`: running tasks get the same timeout, but **queued tasks are dropped** unless configured.

**Read on if:** you see a few 502s or 503s on the dashboard every time you deploy.
:::

## 1. The problem

A rolling deploy replaces old pods with new ones. The old pod gets SIGTERM, and there are two ways to drop requests:

- **Stopping too fast**: the JVM exits while requests are still running, and clients get errors.
- **Stopping too early**: the load balancer has not removed the pod yet and keeps sending new requests to a closed port, giving **502**.

Graceful shutdown fixes the first. `preStop` fixes the second.

## 2. Turning it on in Spring Boot

Two config lines cover the app side.

```properties
# the default since Spring Boot 3.4
server.shutdown=graceful
# wait up to 25 seconds for running requests
spring.lifecycle.timeout-per-shutdown-phase=25s
```

On SIGTERM, Spring switches readiness to `REFUSING_TRAFFIC`, the web server **stops accepting new requests** and waits for running ones. After 25 seconds, whatever is left is cut and shutdown carries on.

More: [what graceful waits for, and what still gets cut](https://steelreed.com/en/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).

## 3. On Kubernetes: preStop and the grace period

Kubernetes sends SIGTERM and removes the pod from the Service **at the same time**, but the load balancer updates a few seconds later. `preStop` keeps the JVM serving normally in the meantime.

```yaml
spec:
  terminationGracePeriodSeconds: 45     # > 10 + 25
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }
      readinessProbe:
        httpGet: { path: /actuator/health/readiness, port: 8080 }
```

Set the rollout to `maxUnavailable: 0`, `maxSurge: 1` so the new pod is **ready** before the old one stops.

## 4. On Docker Compose or a VPS

Without Kubernetes the same points apply; only the config moves.

- `docker stop` waits only **10 seconds** before SIGKILL. Set `stop_grace_period: 40s` in compose.
- Use the exec form `ENTRYPOINT ["java", "-jar", "app.jar"]` so the JVM is PID 1 and **receives SIGTERM**. The shell form runs through `sh` and the signal never reaches the JVM.
- With Nginx in front: remove the upstream (or switch to the new version) **before** stopping the old container.

## 5. Background work

`server.shutdown` covers HTTP only. Since Spring 6.1 (Boot 3.2) executors also stop in a lifecycle phase: running tasks get the phase timeout, then whatever is left is interrupted and the queue is cleared. Older versions interrupt at once.

| Work | Default on shutdown | Config |
| --- | --- | --- |
| `@Async` | running tasks wait for the phase timeout; queued tasks dropped | to run the queue too: `spring.task.execution.shutdown.await-termination=true`, `await-termination-period=20s` |
| `@Scheduled` | same as `@Async` | `spring.task.scheduling.shutdown.await-termination=true` |
| Kafka listener | stops after the current batch, commits offsets | make processing idempotent so a rerun is harmless |
| Multi-minute job | cut off | split it, save progress, make it resumable |

## 6. Proving it

If you don't measure, you don't know. Run steady load during the rollout:

```bash
k6 run --vus 50 --duration 3m smoke.js &
kubectl rollout restart deployment/order-api
```

The result must be **0 failed requests**. If not, check whether errors appear when new pods come up (wrong readiness) or when old pods stop (missing `preStop`, short grace period).

## 7. Exercises

### Exercise 1: Still exit 137

You turned on graceful with a 30-second timeout and a 10-second `preStop`, yet old pods sometimes end with exit 137. Why?

::::deep[Solution to Exercise 1]
`terminationGracePeriodSeconds` defaults to 30 seconds and counts **from the start of `preStop`**. 10 seconds of preStop plus up to 30 seconds of graceful shutdown is 40 seconds, over 30, so Kubernetes sends SIGKILL (137). Raise the grace period to about 45 seconds, or lower `timeout-per-shutdown-phase`. Details: [zero-downtime deploys on Kubernetes](https://steelreed.com/en/interview/devops/zero-downtime-rolling-update-graceful-shutdown/).
::::

## Summary

- Dropped requests during a deploy have two sources: the app stopping mid-request, and the load balancer sending to a stopping pod.
- `server.shutdown=graceful` finishes requests; a `preStop` sleep waits for the load balancer to remove the pod.
- preStop plus graceful must stay under Kubernetes' grace period or Docker's `stop_grace_period`.
- Background work needs its own wait settings; prove it with steady load during a rollout.

Related interview questions: [what graceful shutdown waits for](https://steelreed.com/en/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/) · [zero-downtime deploys on Kubernetes](https://steelreed.com/en/interview/devops/zero-downtime-rolling-update-graceful-shutdown/) · [pods restarting at peak because of probes](https://steelreed.com/en/interview/devops/kubernetes-probes-restart-under-load/) · [readiness, liveness and startup probes](https://steelreed.com/en/interview/devops/kubernetes-readiness-liveness-probes/).

## Useful phrases for interviews

- "Graceful shutdown lets in-flight requests finish before the JVM exits."
- "A preStop sleep gives the load balancer time to stop routing to the pod."
- "The grace period must cover preStop plus the shutdown phase, or the pod gets SIGKILL."
- "Running background tasks get the phase timeout; queued ones need await-termination."
- "We proved it by running load during a rollout and seeing zero errors."
