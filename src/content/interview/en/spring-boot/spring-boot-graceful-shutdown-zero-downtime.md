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

On SIGTERM, with **`server.shutdown=graceful`** (the default since Boot 3.4), the web server **stops accepting new requests** and **waits for in-flight ones** to finish within `spring.lifecycle.timeout-per-shutdown-phase` (30s by default), then closes the DB pool and consumers. That's not enough: the load balancer needs a few seconds to learn the pod is stopping, so you also need a **preStop sleep** and a large enough `terminationGracePeriodSeconds`.

## 1. Why does graceful alone still drop requests?

When a pod is deleted, two things happen **in parallel**:

- The endpoint is removed from the Service, which takes a few seconds to reach every node.
- The container receives SIGTERM.

If the app closes its port immediately, requests still routed to it during those seconds get **connection refused**.

## 2. How do you configure it?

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

**Budget**: 10s preStop + 25s graceful + a few seconds closing resources must be **under 45s**, or Kubernetes sends SIGKILL.

## 3. What besides HTTP must stop cleanly?

- **Kafka consumers**: stop polling, commit offsets of processed records; idempotent processing tolerates reruns.
- **`@Scheduled`/`@Async`**: `spring.task.scheduling.shutdown.await-termination=true` (and the same for execution), with a wait time.
- **Long jobs**: split them and checkpoint; you can't wait forever.
- **WebSocket, SSE**: clients must reconnect on their own.

## 4. What else does the deploy need?

- Rolling update with **`maxUnavailable: 0`**.
- A real **readiness** signal: ready only after warm-up.
- **Measure it**: run a load test during a rolling deploy; the error rate must be zero.

## Summary

- Graceful: stop taking new work, wait for in-flight requests, then close resources.
- Endpoint removal and SIGTERM run in parallel: you need a preStop sleep.
- preStop + graceful timeout < `terminationGracePeriodSeconds`.
- Consumers, schedulers and long jobs must stop cleanly too.

## Follow-up questions

- **How does the JVM handle SIGTERM?** It runs shutdown hooks; Spring registers one to close the context. With SIGKILL nothing runs.
- **SIGTERM never reaches the JVM?** Java must be PID 1, or the entrypoint script must use `exec java ...`.
- **An alternative to `sh -c sleep`?** Kubernetes' built-in `preStop.sleep` action (beta and on by default since 1.30, GA since 1.34), no shell needed in the image.
- **Trap:** "Turning on `server.shutdown=graceful` is enough for zero downtime." Without a preStop delay you still drop requests, because endpoint updates are asynchronous.
