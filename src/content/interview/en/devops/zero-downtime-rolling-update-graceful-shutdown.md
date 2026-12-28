---
title: "How do you deploy Spring Boot on Kubernetes without dropping a request? What do you check when every deploy shows 502s?"
level: senior
access: max
order: 1010
subtopic: delivery
tags: [kubernetes, rolling-update, graceful-shutdown]
posts: [chien-luoc-deploy-rolling-blue-green-canary, twelve-factor-app, spring-boot-auto-configuration-va-vong-doi]
related: [kubernetes-readiness-liveness-probes, blue-green-vs-canary-deployment, nginx-in-front-of-spring-boot, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "Every rolling deploy still shows a few 502s even with `server.shutdown=graceful`. What is the most commonly missing step?"
  options:
    - "The liveness probe is too loose, so new pods get traffic too early"
    - "A `preStop` sleep so endpoints drop the pod before the JVM gets SIGTERM"
    - "A PodDisruptionBudget, since it protects pods during a rollout"
    - "Raise `maxUnavailable` so old pods shut down faster"
  answer: 1
  why: "Endpoints and load balancers update a few seconds late, so a terminating pod still gets requests; a `preStop` sleep waits for removal to finish. A PDB only applies to node drains, not to rollouts."
  wrong:
    - "Readiness, not liveness, decides when a pod gets traffic; and these 502s usually come from old pods shutting down."
    - "A PDB only applies to voluntary evictions such as a node drain; a Deployment's rolling update does not consult it."
    - "Stopping old pods faster leaves more terminating pods still in the endpoints: more 502s and less capacity."
---

## Short answer

A new pod gets traffic only once readiness passes. An old pod waits a few seconds in `preStop` while the Service drops it, then the JVM receives SIGTERM and finishes the requests in progress.

```mermaid
sequenceDiagram
  participant K as Kubernetes
  participant E as Endpoint, LB
  participant P as Pod JVM
  K->>E: remove pod, updates lag seconds
  K->>P: preStop sleep 10 s
  K->>P: SIGTERM, graceful shutdown
  P-->>K: done before grace period
```

**3 points to say:**

1. Readiness reflects real readiness.
2. `preStop` sleep before shutdown.
3. Total time under the grace period.

## 1. Why shutting down a pod causes 502s

Kubernetes starts removing the pod from the Service and starts shutting it down at the same moment. Shutdown is quick, while the load balancer finds out a few seconds later. In that gap requests still go to a port that is already closed, and users see a 502.

Spring Boot's graceful shutdown (the default since 3.4) only looks after requests that have reached the app. To cover the gap, let the pod sleep 10 seconds before SIGTERM:

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }
```

## 2. Setting a long enough `terminationGracePeriodSeconds`

`preStop` counts against `terminationGracePeriodSeconds` too. Ten seconds of sleep plus at most 25 of graceful shutdown leaves 10 to spare. Go past 45 and the pod is SIGKILLed (exit 137), along with whatever it was serving.

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

## 3. Still getting 502s with `preStop` in place

Go through these:

- Is `ENTRYPOINT` in array form? With the string form, a shell receives SIGTERM instead of the JVM.
- Clusters below 1.30 don't enable `preStop.sleep` by default, so use `exec` to call `sleep 10`. Distroless images have no `sleep` command.
- Roll out with `maxUnavailable: 0`, `maxSurge: 1` to keep enough pods.
- The proxy must drop idle connections sooner than the app does, or it sends a request down one the app has just closed.

## Follow-up questions

- **Does a PodDisruptionBudget help?** No. It limits evictions during node drains and cluster upgrades; a rollout doesn't consult it.
- **Kafka consumers on shutdown?** Stop taking new work, finish what's in progress, commit offsets.
- **How do you prove it?** Run steady load during a rollout; the error count must be zero.
- **Trap:** Getting readiness right only covers pods coming up. Most deploy-time 502s come from pods going down.
