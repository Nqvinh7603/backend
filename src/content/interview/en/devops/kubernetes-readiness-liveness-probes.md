---
title: "How do readiness, liveness and startup probes differ? How do you configure them for Spring Boot?"
level: junior
access: pro
order: 80
tags: [kubernetes, probes, actuator]
posts: [chien-luoc-deploy-rolling-blue-green-canary, kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, zero-downtime-rolling-update-graceful-shutdown, jvm-container-crashloop-oomkilled-debug]
---

## Short answer

A failing readiness probe removes the pod from the Service's endpoints but leaves it running; a failing liveness probe makes the kubelet restart the container. A startup probe holds off the other two until the app has started, so a slow-starting JVM is not killed by liveness. Spring Boot exposes `/actuator/health/readiness` and `/actuator/health/liveness` out of the box.

## Deep dive

### What each probe answers

- **Readiness:** "should you send me requests?" — false while starting, warming up, shutting down or temporarily overloaded.
- **Liveness:** "am I stuck in a state I cannot recover from?" — deadlock, dead event loop. Check internal state only.
- **Startup:** "have I finished starting?" — allows a long wait (say 30 × 5 seconds) without loosening liveness.

```yaml
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 5
  failureThreshold: 30
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  periodSeconds: 5
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
```

### The classic mistake

Putting a DB check in liveness: the DB is slow for a moment and every pod restarts at once, turning a small incident into a cascading outage and adding load as JVMs restart. External dependencies, if checked at all, should affect only readiness — and even that needs thought, because a DB outage makes every pod not-ready together.

## Tips & follow-ups

- Spring Boot enables the probe groups automatically when it detects Kubernetes; on shutdown readiness switches to `REFUSING_TRAFFIC` first.
- Follow-up: "Can a long GC pause restart the pod?" — yes, if the liveness timeout and `failureThreshold` are too aggressive.
- Serve probes on a separate management port so they are not starved by an overloaded API thread pool.
- **Common misconception:** readiness and liveness should share one endpoint that checks everything; the two probes have different purposes and consequences.
