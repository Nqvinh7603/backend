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

Requests are what is reserved for the pod, and Kubernetes picks a node by them. Limits are the ceiling: over CPU the pod is throttled, over memory it is killed (OOMKilled).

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

## 1. Setting the memory limit and heap for the JVM

```yaml
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }          # no tight CPU limit
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
```

75% of 1 GiB is 768 MiB of heap, which leaves 256 MiB for metaspace, thread stacks and direct buffers. The kernel counts all of it against the limit. So `-Xmx2g` with a 2 GiB limit is almost certain to be OOMKilled.

Setting the memory request equal to the limit means the node always has what the pod needs. A lower request packs in more pods, but the node can run out of RAM when they all get busy.

## 2. CPU limits cause throttling and raise p99

The CPU limit is enforced per 100 ms window. A limit of 2 CPUs allows 200 ms of CPU in each one. Eight threads busy with requests, GC and JIT use that up in 25 ms, and the whole app waits out the other 75 ms. Drop the CPU limit or make it generous, but still declare the request.

## 3. Keeping the HPA from over-scaling after a deploy

The HPA's percentage is relative to the request. A new pod still busy with JIT that uses 1 CPU on a `500m` request reads as 200%, so the HPA sees overload and adds pods, and those warm up the same way.

First set the request close to steady-state usage, then add a stabilization window so the HPA waits. If it still swings, scale on requests per second per pod, or on queue lag for workers.

## Follow-up questions

- **Why OOMKilled with no error in the log?** The kernel kills the process from outside, and the JVM has no time to write anything.
- **What if the CPU request is too low?** The denominator is small, so the percentage jumps around and the pod count keeps going up and down.
- **Trap:** With `-Xmx` equal to the memory limit it runs fine at first and is killed only once the heap fills, usually at peak hour.
