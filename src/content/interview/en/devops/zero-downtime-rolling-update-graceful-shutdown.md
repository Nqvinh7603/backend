---
title: "How do you deploy Spring Boot on Kubernetes without dropping a request? What do you check when every deploy shows 502s?"
level: senior
access: pro
order: 640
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
---

## Short answer

It must be right at **both ends of a pod's life**: **on the way up**, take traffic only when readiness is truly ready; **on the way down**, a **`preStop` sleep** gives endpoints time to drop the pod, then the JVM receives SIGTERM and **graceful shutdown** completes within `terminationGracePeriodSeconds`.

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

1. **Up**: readiness reflects real readiness, roll out with `maxUnavailable: 0`, `maxSurge: 1`.
2. **Down**: exec-form `ENTRYPOINT` so **SIGTERM reaches the JVM**, **preStop sleep**, `server.shutdown=graceful`; **preStop + shutdown < grace period**, or you get SIGKILL.
3. A **PodDisruptionBudget** protects node drains, **not** rollouts; 502s during deploys almost always come from the points above.

## 1. Why is preStop needed?

- When a pod is deleted, the kubelet sends SIGTERM and the control plane removes the endpoint **in parallel**.
- Ingress/kube-proxy update **a few seconds late**: meanwhile requests still reach a pod whose listener is closed → **502/connection refused**.

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }   # K8s 1.30+ (GA 1.34); older: exec sleep
```

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

**preStop + shutdown time < grace period**, or the pod is SIGKILLed (exit 137).

## 2. Checklist for 502s during deploys?

1. Match error times against `Killing` and `Readiness probe failed` events.
2. **Startup**: does readiness reflect real readiness (connection pool, cache warm-up)? Consider `minReadySeconds`.
3. **Shutdown**: does SIGTERM reach the JVM (shell form swallows it), is there a preStop?
4. **Keep-alive**: the proxy's idle timeout must be **shorter** than the app's.
5. **Rollout**: `maxUnavailable: 0`, `maxSurge: 1` to keep full capacity.

## 3. Disruptions other than deploys?

- A **PodDisruptionBudget** limits how many pods are removed at once during node drains and cluster upgrades.
- It **doesn't apply** to Deployment rollouts or OOM-killed pods.
- Misconfigured (`minAvailable` equal to the replica count, or 1 replica with `maxUnavailable: 0`), it makes **drains hang forever**.

## Follow-up questions

- **Kafka consumers/background jobs on shutdown?** Stop taking new work, finish in-flight work, commit offsets.
- **How do you prove zero downtime?** Run a continuous load test during the rollout: the error count must be zero.
- **What does `server.shutdown=graceful` do?** Stops accepting new requests, waits for in-flight ones up to `spring.lifecycle.timeout-per-shutdown-phase` (30s by default), then closes the DB pool and consumers; it is the default since Boot 3.4.
- **Trap:** "A readiness probe is enough for zero downtime." Pod shutdown is where most errors happen.

::::deep[The race between SIGTERM and endpoint removal]
This is the part most candidates miss. Deleting a pod triggers two independent things: the kubelet runs preStop then sends SIGTERM, and the EndpointSlice controller removes the pod from the Service, after which each kube-proxy and ingress controller updates its rules. Nothing guarantees the second finishes before the first. The `preStop sleep` doesn't fix the race, it **buys time for it**: the pod keeps serving normally for those seconds, and only then starts shutting down.
::::

::::deep[Stopping cleanly beyond HTTP, and why SIGTERM never reaches the JVM]
- **Kafka consumers**: stop polling, commit offsets of processed records; keep processing idempotent so a rerun is safe.
- **`@Scheduled`/`@Async`**: `spring.task.scheduling.shutdown.await-termination=true` (and the same for `spring.task.execution`), with a wait period.
- **Long jobs**: split them and checkpoint; you cannot wait forever.
- **WebSocket, SSE**: clients must reconnect on their own.

On SIGTERM the JVM runs shutdown hooks, and Spring registers one to close the context; on SIGKILL nothing runs. The signal only reaches the JVM if Java is PID 1, or the entrypoint script uses `exec java ...`. Example budget: 10s preStop + 25s graceful + a few seconds to close resources must stay under the 45s grace period.
::::
