---
title: "How do you deploy Spring Boot on Kubernetes without dropping a request? What do you check when every deploy shows 502s?"
level: senior
access: pro
order: 180
tags: [kubernetes, rolling-update, graceful-shutdown]
posts: [chien-luoc-deploy-rolling-blue-green-canary, twelve-factor-app]
related: [kubernetes-readiness-liveness-probes, blue-green-vs-canary-deployment, nginx-upstream-keepalive-buffering-retry]
---

## Short answer

Both ends of the pod lifecycle must be right. On the way up: receive traffic only once readiness is truly ready, and roll out within `maxSurge`/`maxUnavailable`. On the way down: the JVM must receive SIGTERM (exec-form `ENTRYPOINT`), a `preStop` sleep of a few seconds lets endpoints and load balancers drop the pod, graceful shutdown finishes in-flight requests, and `terminationGracePeriodSeconds` must be long enough. 502s on every deploy almost always trace back to one of these.

## Deep dive

### Why preStop is needed

When a pod is deleted, the kubelet sends SIGTERM and the control plane removes the endpoint **in parallel**. Ingress/kube-proxy take a few seconds to catch up, so during that window requests still reach a pod whose listener is closed → 502/connection refused.

```yaml
spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }   # K8s 1.30+ (GA 1.34), older: exec sleep
```

```properties
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=25s
```

preStop plus shutdown time must stay below the grace period, otherwise the pod gets SIGKILLed (exit 137).

### 502 investigation checklist

1. Correlate error timestamps with the pod's `Killing` and `Readiness probe failed` events.
2. Startup: does readiness reflect real readiness (connection pool, cache warm-up)? Consider `minReadySeconds`.
3. Shutdown: does SIGTERM reach the JVM (shell form swallows it)? Is there a preStop?
4. Keep-alive: the proxy holds connections to old pods; the proxy's idle timeout must be shorter than the app's, otherwise it sends into a connection the backend just closed.
5. Rollout: `maxUnavailable: 0`, `maxSurge: 1` to always keep full capacity.

### Disruptions beyond deploys

A PodDisruptionBudget limits how many pods are evicted at once during node drains and cluster upgrades. It does not apply to Deployment rollouts or OOM kills. Misconfigured (`minAvailable` equal to the replica count, or 1 replica with `maxUnavailable: 0`), it blocks drains forever.

## Tips & follow-ups

- Strong signal: explain the race between SIGTERM and endpoint removal; most candidates miss it.
- Kafka consumers and background jobs must also stop taking new work and commit offsets on shutdown.
- Prove it with a continuous load test during a rollout: the error count must be zero.
- **Common misconception:** a readiness probe alone gives zero downtime; shutdown is where most errors happen.
