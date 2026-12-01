---
title: "How do Kubernetes requests and limits differ? How should you set them for the JVM and the HPA?"
level: mid
access: pro
order: 440
subtopic: kubernetes
tags: [kubernetes, resources, jvm, hpa]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-pod-deployment-service, jvm-container-crashloop-oomkilled-debug, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "A JVM pod has a 2 GiB memory limit. How do you set memory sensibly?"
  options:
    - "Memory request = limit, heap about 70–75% of the limit via `MaxRAMPercentage`"
    - "`-Xmx2g` so the heap uses exactly the memory limit"
    - "Drop the memory limit and let the JVM take node RAM as needed"
    - "Heap at 100% of the limit, since off-heap memory is not counted by the cgroup"
  answer: 0
  why: "The JVM also has metaspace, thread stacks and direct buffers outside the heap, all counted against the memory limit; a ~75% heap leaves room for them. `-Xmx2g` with a 2 GiB limit is almost certain to be OOMKilled."
---

## Short answer

**Requests** are what the scheduler uses to place a pod and are the **guaranteed amount**; **limits** are a **hard ceiling**. Exceeding the CPU limit means **throttling**, exceeding the memory limit means **OOMKilled**.

```mermaid
flowchart TD
  R["requests"] --> S["Scheduler places pod<br/>guaranteed amount"]
  L["limits: hard ceiling"] --> C["Over CPU: throttle, p99 up"]
  L --> M["Over memory: OOMKilled"]
  R --> H["HPA computes % of request"]
```

**3 points to say:**

1. For the JVM: **memory request = limit**, heap at **~70–75% of the limit** via `MaxRAMPercentage`, leaving room for off-heap memory.
2. Set CPU requests to real usage and usually **no tight CPU limit**: the CFS quota's 100 ms period **throttles** GC and JIT, and p99 jumps.
3. HPA flaps on deploy because JVM startup burns CPU: use a **stabilization window** and load-based metrics (**RPS per pod, consumer lag**).

## 1. What happens when they're wrong?

- **Requests too low**: nodes get overpacked and contended; under memory pressure, pods above their request are **evicted first**. Request = limit for both CPU and memory gives QoS **`Guaranteed`**, the least likely to be evicted.
- **Memory limit too close to the heap**: the JVM also uses off-heap memory, and RSS over the limit gets killed by the kernel **even with heap to spare**. How to size it is in [Why is a JVM's RSS larger than -Xmx](/en/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).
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

## Follow-up questions

- **Where do you see throttling?** The `container_cpu_cfs_throttled_periods_total` metric.
- **What should the numbers be based on?** Measurements (p95 RSS, CPU under load) plus 20–30% headroom; VPA in recommend mode helps suggest them.
- **Why add `ExitOnOutOfMemoryError`?** When the heap truly fills, the JVM exits at once and Kubernetes restarts a clean pod instead of running on in a broken state.
- **Trap:** "Setting `-Xmx` equal to the memory limit is safe." Off-heap memory will get the pod OOMKilled.
