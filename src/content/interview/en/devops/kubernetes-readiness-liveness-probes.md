---
title: "How do readiness, liveness and startup probes differ? How do you configure them for Spring Boot?"
level: junior
access: pro
order: 320
subtopic: kubernetes
tags: [kubernetes, probes, actuator]
posts: [chien-luoc-deploy-rolling-blue-green-canary, kubernetes-cho-backend-dev, spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-pod-deployment-service, zero-downtime-rolling-update-graceful-shutdown, jvm-container-crashloop-oomkilled-debug, spring-boot-actuator-endpoints-security]
---

## Short answer

A failing **readiness** probe **removes the pod from the Service's endpoints** but leaves it running; a failing **liveness** probe makes the kubelet **restart the container**. A **startup probe** holds off the other two until the app has started, so a slow-starting JVM isn't killed by liveness. Spring Boot provides `/actuator/health/readiness` and `/actuator/health/liveness` out of the box.

## 1. What does each probe answer?

| Probe | Question | On failure |
|---|---|---|
| Readiness | "Should you send me requests?" (starting, warming up, shutting down, briefly overloaded) | Removed from endpoints |
| Liveness | "Am I stuck in a way I can't recover from?" (deadlock, dead event loop) | Container restarted |
| Startup | "Have I finished starting?" | The other two don't run yet |

Liveness **checks internal state only**.

## 2. Sample config

```yaml
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 5
  failureThreshold: 30        # waits up to 150 seconds
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  periodSeconds: 5
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
```

## 3. What's the classic mistake?

- **Checking the DB in liveness**: a briefly slow DB makes **every pod restart at once**, turning a small incident into a cascading outage and adding load while JVMs restart.
- External dependencies, if checked at all, should affect only **readiness**; and even there think twice, because a dead DB makes **every pod not-ready together**.

## 4. What does Spring Boot provide?

- It enables the probe groups automatically when it detects Kubernetes.
- On shutdown, readiness switches to **`REFUSING_TRAFFIC`** first so the pod leaves the endpoints.

## Summary

- Readiness: should it get traffic; liveness: does it need a restart.
- A startup probe for slow-starting JVMs.
- Liveness never checks external dependencies.
- Spring Boot ships both endpoints and flips readiness on shutdown.

## Follow-up questions

- **Can a long GC pause get the pod restarted?** Yes, if the liveness timeout and `failureThreshold` are too strict.
- **Which port should probes use?** **A separate management port**, so an overloaded API thread pool doesn't block them.
- **Can the app flip its own readiness?** Yes: `AvailabilityChangeEvent.publish(ctx, ReadinessState.REFUSING_TRAFFIC)`, for example when consumer lag gets too large.
- **Trap:** "Readiness and liveness share one endpoint that checks everything." The two probes have different purposes and consequences.

::::deep[Working out how much a probe tolerates]
Time from getting stuck to restart ≈ `periodSeconds × failureThreshold` (plus `timeoutSeconds`). With the config above: liveness 10 s × 3 = ~30 seconds. If a full GC can pause for 5–10 seconds, the default 1-second timeout will fail repeatedly; set `timeoutSeconds` to a few seconds with enough `failureThreshold`, then fix the root cause, the GC pause, rather than only loosening the probe.
::::

::::deep[Why a slow DB keeps restarting the whole fleet, and health groups]
1. The `db` health indicator takes longer than the probe's `timeoutSeconds`, so the probe times out.
2. Liveness includes `db`; after `failureThreshold` failures the kubelet kills the pod.
3. The new pod starts, reopens its connection pool and loads the DB further; the loop repeats.

```yaml
management.endpoint.health.group:
  liveness.include: livenessState            # no db
  readiness.include: readinessState,db       # think hard before adding dependencies
```

With `db` in readiness, a shared DB outage makes every pod not-ready and the ingress returns 503; sometimes it is better to let the app return controlled errors through a circuit breaker. For external dependencies such as a payment gateway, don't call the real API on every probe: use the recent error rate or a cached result, for observation and alerting only. For slow startup use a `startupProbe` rather than stretching the liveness `initialDelaySeconds`.
::::
