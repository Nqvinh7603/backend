---
title: "How do liveness and readiness probes differ? Why can a slow database make every pod restart in a loop?"
level: mid
access: pro
order: 200
tags: [actuator, kubernetes, health-check]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [spring-boot-actuator-endpoints-security, spring-boot-graceful-shutdown-zero-downtime, micrometer-metrics-cardinality-alerting]
---

## Short answer

**Liveness** asks "is the process alive?"; when it fails, Kubernetes **restarts** the container. **Readiness** asks "can it take traffic?"; when it fails, the pod is **removed from the Service** but not restarted. If liveness also checks the database, a 30-second DB slowdown restarts every pod, and the restarts pile connections onto an already weak DB.

## 1. How do the two probes differ?

| Criterion | Liveness | Readiness |
|---|---|---|
| Question | Does it need a restart? | Should requests be sent to it? |
| On failure | Kill and restart the container | Removed from the Service endpoints |
| Should check | The app's internal state | Internal state, dependencies with care |

## 2. How do you configure it in Spring Boot?

Spring Boot ships `/actuator/health/liveness` and `/actuator/health/readiness`, enabled automatically on Kubernetes.

```yaml
management.endpoint.health.group:
  liveness.include: livenessState            # no db
  readiness.include: readinessState,db       # think twice before adding dependencies
```

## 3. Why does a slow DB make the whole cluster restart in a loop?

1. The `db` health indicator runs longer than the probe's `timeoutSeconds`, so the probe times out.
2. Liveness includes `db`; after `failureThreshold` failures the kubelet kills the pod.
3. The new pod starts and opens its connection pool, overloading the DB further. The loop repeats.

**Fix**: take dependencies out of liveness. With `db` in readiness, a shared DB outage makes every pod not-ready and the ingress returns 503; sometimes it is better to let the app return controlled errors through a circuit breaker.

## 4. What about an app that starts slowly?

Use a **`startupProbe`**: liveness only begins once the startup probe succeeds. Don't stretch liveness `initialDelaySeconds`.

## Summary

- Liveness fails: restart. Readiness fails: stop sending traffic.
- Liveness reflects internal state only; it doesn't check the DB.
- Probes must be cheap, fast (a few ms) and side-effect free.
- Slow startup: `startupProbe`.

## Follow-up questions

- **What happens at shutdown?** The app moves readiness to `REFUSING_TRAFFIC` so the load balancer stops sending requests.
- **Can you change the state yourself?** `AvailabilityChangeEvent.publish(ctx, ReadinessState.REFUSING_TRAFFIC)`, for example when consumer lag is too high.
- **A health check for an external payment gateway?** Don't call the real API on every probe; use the recent error rate or a cached result, and keep it out of liveness/readiness.
- **Trap:** "The more a health check checks, the safer." Dependencies in liveness are a common cause of cascading failure.

::::deep[Health indicators for external dependencies]
Calling a third party's real API on every probe costs money and invites rate limiting. A sensible indicator reads a cached result or the error rate of recent real calls, uses a short timeout, and exists only for observability and alerts. Kubernetes should not restart or drain your pods just because a partner is slow.
::::
