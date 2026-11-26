---
title: "How does graceful shutdown work in Spring Boot, and what do you need for deploys that drop no requests?"
level: senior
access: pro
order: 210
tags: [graceful-shutdown, deployment, kubernetes]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [kubernetes-liveness-readiness-spring-boot, spring-bean-lifecycle-beanpostprocessor]
---

## Short answer

On SIGTERM, with `server.shutdown=graceful` (the default since Boot 3.4), the web server stops accepting new requests and waits for in-flight ones to finish within `spring.lifecycle.timeout-per-shutdown-phase` (30s by default), then closes the context, DB pool and consumers. That alone isn't enough: the load balancer/kube-proxy needs a few seconds to learn the pod is going away, so you need a delay before stopping intake (a preStop sleep), readiness switching to not-ready, and `terminationGracePeriodSeconds` larger than the total wait.

## Deep dive

When a pod is deleted on Kubernetes, two things happen **in parallel**: the endpoint is removed from the Service (propagating to all nodes takes seconds) and the container receives SIGTERM. If the app closes its port immediately, requests still routed to it during those seconds fail with connection refused.

```yaml
# Kubernetes
terminationGracePeriodSeconds: 45
lifecycle:
  preStop:
    exec: { command: ["sh", "-c", "sleep 10"] }
```

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

Time budget: 10s preStop + 25s graceful + a few seconds closing resources must stay under 45s, otherwise Kubernetes sends SIGKILL.

Non-HTTP work must also stop cleanly:

- **Kafka consumers:** stop polling, commit offsets for processed records; idempotent processing tolerates replays.
- **`@Scheduled`/`@Async`:** `spring.task.scheduling.shutdown.await-termination=true` and the equivalent for execution, with a wait period.
- **Long jobs:** split into chunks with checkpoints, since you can't wait forever.
- **Long-lived connections** (WebSocket, SSE): clients must reconnect on their own.

Pair this with rolling updates using `maxUnavailable: 0`, a meaningful readiness probe, and an app that reports ready only after warm-up.

## Tips & follow-ups

- Follow-up: how does Java receive SIGTERM? The JVM runs shutdown hooks and Spring registers one to close the context; on SIGKILL nothing runs.
- Scoring point: the JVM must be PID 1 or started with `exec` in the entrypoint script, otherwise SIGTERM never reaches it.
- Measure it: run a load test during a rolling deploy and verify a zero error rate.
- **Common misconception:** "`server.shutdown=graceful` gives zero downtime". Without a preStop delay you still drop requests because endpoint updates are asynchronous.
