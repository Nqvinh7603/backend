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

When **readiness** fails, the pod is **removed from the Service** but keeps running; when **liveness** fails, Kubernetes **restarts the container**. A **startup probe** holds off the other two until the app has started, so a slow JVM isn't killed by mistake.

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

## 1. What does each probe ask?

Like a shop clerk: readiness is "free to serve customers?" (if busy, flip the sign); liveness is "still conscious?" (if they faint, bring someone else).

| Probe | Question | On failure |
|---|---|---|
| Readiness | should requests come to me? | removed from the Service |
| Liveness | am I stuck beyond self-recovery? | container restarted |
| Startup | have I finished starting? | the other two wait |

## 2. A sample configuration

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

Spring Boot provides both endpoints; on shutdown, readiness switches to refusing traffic first.

## 3. What's the classic mistake?

Liveness that checks the DB. When the DB is slow for 30 seconds, **every pod restarts at once**, new pods reopen connections and overload the DB further: a cascading outage. Liveness checks only the app's **internal state**.

## Follow-up questions

- **How long until a restart?** About `periodSeconds × failureThreshold`, ~30 seconds above.
- **Should readiness check the DB?** Think twice: if a shared DB dies, every pod goes not-ready and the system returns 503.
- **Trap:** "Slow startup? Raise liveness `initialDelaySeconds`." Use a startup probe instead of loosening liveness.
