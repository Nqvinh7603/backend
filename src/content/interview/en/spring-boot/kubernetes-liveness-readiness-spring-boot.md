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

Liveness answers "is the process alive, does it need a restart?"; on failure Kubernetes kills and restarts the container. Readiness answers "can it take traffic?"; on failure the pod is removed from the Service but not restarted. If liveness also checks the database, a 30-second DB slowdown makes every pod fail liveness and restart at once, and the restarts pile new connections onto the struggling DB: an infrastructure hiccup becomes a full outage. Liveness should reflect only the app's internal state.

## Deep dive

Spring Boot provides the groups `/actuator/health/liveness` and `/actuator/health/readiness` (auto-enabled on Kubernetes). A sane configuration:

```yaml
management.endpoint.health.group:
  liveness.include: livenessState            # no db
  readiness.include: readinessState,db       # think twice before adding dependencies
```

Breaking down "slow DB, pods restart continuously":

1. The `db` health indicator runs a query with a timeout longer than the probe's `timeoutSeconds` → the probe times out.
2. Liveness includes `db` → after `failureThreshold` failures, the kubelet kills the pod.
3. New pods start, warm up and open connection pools → the DB gets even more overloaded.

Fix: remove dependencies from liveness; for readiness, think carefully, because if a shared DB dies every pod goes not-ready and the ingress returns 503 (sometimes it is better for the app to fail in a controlled way with a circuit breaker). Use a `startupProbe` for slow-starting apps instead of inflating the liveness `initialDelaySeconds`.

When writing a health indicator for an external payment gateway: don't call the real API on each probe (costly, rate-limited); use a cached result or recent error rate, a short timeout, and keep it out of liveness/readiness, for observation and alerting only.

## Tips & follow-ups

- Follow-up: during a deploy, the app switches readiness to `REFUSING_TRAFFIC` on shutdown so the load balancer stops sending requests.
- Scoring point: probes must be cheap, fast (a few ms) and side-effect free.
- You can change state with `AvailabilityChangeEvent.publish(ctx, ReadinessState.REFUSING_TRAFFIC)`, e.g. when consumer lag is too high.
- **Common misconception:** "the more a health check verifies, the safer". Checking dependencies in liveness is a common cause of cascading failure.
