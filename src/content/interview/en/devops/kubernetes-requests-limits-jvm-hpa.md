---
status: hidden
title: "How do Kubernetes requests and limits differ? How should you set them for the JVM and the HPA?"
level: mid
access: pro
order: 570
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
  wrong:
    - "Beyond the heap there are metaspace, thread stacks and direct buffers. Together they pass 2 GiB and the pod is OOMKilled."
    - "With no limit a leaking pod can eat the node's RAM and take other pods down with it."
    - "The cgroup counts all of the process's memory, off-heap included. A 100% heap leaves no room for that part."
---

## Short answer

**Requests** are what Kubernetes uses to place a pod on a node and are **guaranteed**; **limits** are a **hard ceiling**. Over the CPU limit the pod is **throttled**; over the memory limit it's **killed** (OOMKilled).

```mermaid
flowchart TD
  R["requests"] --> S["Scheduler places pod<br/>guaranteed amount"]
  L["limits: hard ceiling"] --> C["Over CPU: throttle, p99 up"]
  L --> M["Over memory: OOMKilled"]
  R --> H["HPA computes % of request"]
```



**3 points to say:**

1. Memory request = limit, heap ~75%.
2. No tight CPU limit.
3. HPA needs damping.

## 1. How do you size JVM memory?

Like renting storage: the request is space reserved for sure, the limit is the wall you can't cross; you can't fill it all with goods (heap) because aisles and shelves (off-heap memory) need room.

```yaml
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }          # no tight CPU limit
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
```

The JVM also has metaspace, thread stacks and off-heap buffers, all counted against the limit. `-Xmx2g` with a 2 GiB limit is almost certain to be OOMKilled.

## 2. Why no tight CPU limit?

The CPU limit is enforced per 100 ms window. When GC or JIT bursts, the pod gets throttled and p99 latency jumps, even though average CPU is low.

## 3. HPA swings on every deploy?

JVM startup **burns CPU**, new pods look overloaded, HPA adds pods, which burn CPU too. Fix: set requests at steady-state usage, add a **stabilization window**, or scale on **requests per second per pod** or queue lag.

## Follow-up questions

- **OOMKilled with no error in logs?** The kernel kills it from outside when total memory exceeds the limit.
- **What does HPA's percentage measure?** A percent of the request; a request set too low makes it swing.
- **Trap:** "Set `-Xmx` equal to the memory limit." Leave room for off-heap memory.
