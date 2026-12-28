---
status: hidden
title: "How do readiness, liveness and startup probes differ? How do you configure them for Spring Boot?"
level: mid
access: pro
order: 540
subtopic: kubernetes
tier: core
tags: [kubernetes, probes, actuator]
posts: [chien-luoc-deploy-rolling-blue-green-canary, kubernetes-cho-backend-dev, spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-pod-deployment-service, zero-downtime-rolling-update-graceful-shutdown, jvm-container-crashloop-oomkilled-debug, spring-boot-actuator-endpoints-security]
quiz:
  question: "A Spring Boot app's liveness probe also checks the DB connection. The DB is slow for 30 seconds. What happens?"
  options:
    - "Pods are removed from the Service but keep running until the DB recovers"
    - "Nothing, because liveness only runs while the pod starts up"
    - "The startup probe pauses liveness until the DB is healthy"
    - "Every pod restarts at once though none is broken, a cascading outage"
  answer: 3
  why: "A failed liveness probe makes the kubelet restart the container, so checking an external dependency restarts every pod at once when the DB is slow. Being removed from endpoints while still running is what readiness does."
  wrong:
    - "Removed from the Service but still running is what readiness does. A liveness failure restarts the container."
    - "Liveness runs periodically for the container's whole life, not only at startup."
    - "The startup probe runs only at startup; once it succeeds it is done and never pauses liveness later."
---

## Short answer

When readiness fails, the pod leaves the Service but keeps running. When liveness fails, the container is restarted. A startup probe holds the other two back until the app has started.

```mermaid
flowchart TD
  S["Startup probe"] -->|"not done: wait"| S
  S -->|"done"| P["Enable readiness + liveness"]
  P --> R{"Readiness fails?"}
  R -->|"yes"| E["Out of endpoints, still runs"]
  P --> L{"Liveness fails?"}
  L -->|"yes"| K["Restart container"]
```

**3 points to say:**

1. Readiness: should it get traffic?
2. Liveness: is it stuck and needs a restart?
3. Liveness never checks the DB.

## 1. Startup probe for a slow-starting app

Suppose a Spring Boot app takes 40 seconds to start. In the configuration below, 3 liveness failures 10 seconds apart mean a restart. If liveness ran from the beginning, the app would be killed at around second 30 and never come up. The startup probe covers this stretch: it gives the app up to 5 × 30 = 150 seconds, and the other two begin only after it succeeds.

```yaml
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 5
  failureThreshold: 30        # wait up to 150 seconds
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
```

Spring Boot provides both endpoints. When the app shuts down, readiness switches to refusing traffic first.

## 2. When to use readiness and when to use liveness

If the app can't serve for a while, say it is loading a cache, let readiness fail. The pod stops getting new requests and rejoins the Service by itself once it is done.

Liveness is for an app so stuck that only a restart helps, such as a deadlock. A restart drops requests in progress, so if you hesitate between the two, choose readiness.

## 3. Why liveness should not check the DB

Suppose liveness also checks the DB connection and the DB is slow for 30 seconds. Every pod shares that DB, so they all fail, restart, and reopen their connections together, which overloads the DB further. Nothing was wrong with the app. Liveness should look only at the app's internal state, and `/actuator/health/liveness` does so by default.

## Follow-up questions

- **How long until a restart?** About `periodSeconds × failureThreshold`, 30 seconds above.
- **Should readiness check the DB?** Think twice: if a shared DB dies, every pod leaves the Service and the whole system returns 503.
- **Trap:** Raising liveness `initialDelaySeconds` for a slow start means guessing a number, and if you guess low the app gets killed again. Use a startup probe.
