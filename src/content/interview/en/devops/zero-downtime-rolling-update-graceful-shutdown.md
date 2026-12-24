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

Both **ends** must be right: **on the way up**, a pod takes traffic only when readiness is truly ready; **on the way down**, a **`preStop` sleep** lets the Service remove the pod first, then the JVM gets SIGTERM and **shuts down gracefully**.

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

## 1. Why is `preStop` needed?

Like a café closing: hang the "closed" sign a few minutes early so no new customers come in, then serve those already seated.

- When a pod is deleted, Kubernetes sends SIGTERM and removes it from the Service **at the same time**.
- Load balancers update **a few seconds late**: requests still reach a pod that closed its port, giving **502**.

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }
```

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

10 seconds waiting + 25 seconds graceful shutdown must be **under 45 seconds**, or the pod is SIGKILLed (exit 137).

## 2. What else to check if deploys still fail?

- An array-form `ENTRYPOINT` so SIGTERM reaches the JVM.
- `preStop.sleep` needs Kubernetes 1.30+; older clusters use `exec` to call `sleep 10`, and the image (distroless) must contain `sleep`.
- Rollout with `maxUnavailable: 0`, `maxSurge: 1` to keep enough pods.
- The proxy's idle keep-alive timeout must be **shorter** than the app's.

## 3. When does a PodDisruptionBudget apply?

A PDB limits how many pods go down at once when **draining nodes** or upgrading the cluster; it **doesn't apply** to rollouts.

## Follow-up questions

- **Kafka consumers on shutdown?** Stop taking new work, finish what's in progress, commit offsets.
- **Proving zero downtime?** Run continuous load during a rollout: errors must be zero.
- **Trap:** "A readiness probe is enough." Most errors happen while pods shut down.
