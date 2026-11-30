---
title: "How do Kubernetes requests and limits differ? How should you set them for the JVM and the HPA?"
level: mid
access: pro
order: 440
subtopic: kubernetes
tags: [kubernetes, resources, jvm, hpa]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-pod-deployment-service, jvm-container-crashloop-oomkilled-debug]
---

## Short answer

**Requests** are what the scheduler uses to place a pod and are **the guaranteed amount**; **limits** are **hard caps**. Going over the CPU limit means **throttling** (slowness); going over the memory limit means **OOMKilled**. For the JVM: **memory request = limit**, heap at **~70–75% of the limit** via `MaxRAMPercentage`, CPU request from real usage, and usually **no tight CPU limit**.

## 1. What happens when they're wrong?

- **Requests too low**: nodes get overpacked and contended; under memory pressure, pods above their request are **evicted first**. Request = limit for both CPU and memory gives QoS **`Guaranteed`**, the least likely to be evicted.
- **Memory limit too close to the heap**: the JVM also has metaspace, thread stacks (~1 MB each), code cache, direct buffers, GC; RSS over the limit gets killed by the kernel **even with heap to spare**.
- **Low CPU limit**: CFS quota is counted per **100 ms period**; parallel GC and multi-threaded JIT exhaust the quota early and **p99 spikes**. The JVM also derives its CPU count from the limit and picks fewer GC threads.

## 2. Sample config

```yaml
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }          # no tight CPU limit
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
```

## 3. The HPA oscillates on every deploy?

- JVM startup **burns CPU** (JIT, class loading): new pods look overloaded → HPA adds pods → those new pods burn CPU too.
- Utilization is **a percentage of the request**; a low request makes the percentage swing wildly.
- Fix:
  - Set requests at **steady-state** usage.
  - `behavior`: a **stabilization window**, a cap on pods added per minute.
  - Cut startup CPU: AppCDS, CRaC.
  - Scale on metrics closer to load: **requests/second per pod, consumer lag**.

## Summary

- Requests for scheduling and guarantees; limits are hard caps.
- Memory request = limit, heap ~75%.
- Avoid tight CPU limits; throttling inflates p99.
- HPA: stabilization windows, metrics that track real load.

## Follow-up questions

- **Where do you see throttling?** The `container_cpu_cfs_throttled_periods_total` metric.
- **What should the numbers be based on?** Measurements (p95 RSS, CPU under load) plus 20–30% headroom; VPA in recommend mode helps suggest them.
- **Trap:** "Setting `-Xmx` equal to the memory limit is safe." Off-heap memory will get the pod OOMKilled.

::::deep[A fixed `-Xmx` or a percentage]
A fixed `-Xmx` works, but every change to the memory limit must be mirrored; forget it and the heap is too big (OOMKilled) or too small (wasted). `MaxRAMPercentage` adapts to the container's limit. Pair it with `ExitOnOutOfMemoryError` so when the heap truly fills, the JVM exits immediately and Kubernetes restarts a clean pod instead of running on in a broken state.
::::
