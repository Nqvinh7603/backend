---
title: "How do Kubernetes requests and limits differ? How should you set them for the JVM and the HPA?"
level: mid
access: pro
order: 140
tags: [kubernetes, resources, jvm, hpa]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-pod-deployment-service, jvm-container-crashloop-oomkilled-debug]
---

## Short answer

Requests are what the scheduler uses to place a pod on a node and the amount guaranteed to it; limits are a hard ceiling. Exceed the CPU limit and you get throttled (slow); exceed the memory limit and you get OOMKilled. For the JVM: set memory request = limit, heap around 70–75% of the limit via `MaxRAMPercentage`, CPU request at real usage, and usually no tight CPU limit to avoid throttling.

## Deep dive

### What goes wrong when they are wrong

- **Request too low:** nodes get overpacked, pods contend, and under memory pressure pods above their request are evicted first. QoS: request = limit for both CPU and memory gives `Guaranteed`, the least likely to be evicted.
- **Memory limit too close to heap:** the JVM also has metaspace, thread stacks (~1 MB each), code cache, direct buffers and GC structures; once total RSS exceeds the limit the kernel kills it even with free heap.
- **CPU limit too low:** CFS quota works in 100 ms periods; parallel GC and JIT threads burn the quota early and p99 latency spikes. The JVM also derives its CPU count from the limit and picks fewer GC threads.

```yaml
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
```

### HPA flapping on every deploy

JVM startup is CPU-heavy (JIT, class loading), so new pods look overloaded, the HPA adds pods, and those new pods burn CPU too. Utilisation is a percentage of the request, so a low request makes it jump wildly. Fixes: set requests at steady-state usage, configure `behavior` (stabilisation window, cap on pods added per minute), cut startup CPU (AppCDS, CRaC), or scale on a metric closer to load such as requests per second per pod or consumer lag.

## Tips & follow-ups

- Strong signal: base numbers on measurements (p95 RSS, CPU under load) plus 20–30% headroom, not guesses; VPA in recommendation mode helps.
- Follow-up: "Where do you see throttling?" — the `container_cpu_cfs_throttled_periods_total` metric.
- A fixed `-Xmx` works too but must change with the limit; a percentage adapts.
- **Common misconception:** setting `-Xmx` equal to the memory limit is safe; off-heap memory will get the pod OOMKilled.
