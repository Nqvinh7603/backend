---
status: hidden
title: "A Spring Boot pod is in CrashLoopBackOff or restarts with exit code 137. How do you investigate?"
level: senior
access: pro
order: 650
subtopic: k8s-ops
tags: [kubernetes, debugging, jvm, oom]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-requests-limits-jvm-hpa, kubernetes-readiness-liveness-probes, dockerfile-spring-boot-best-practices, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "A Spring Boot pod restarts; `kubectl describe pod` shows Last State: OOMKilled, exit 137, but the logs have no `OutOfMemoryError`. Which explanation is right?"
  options:
    - "Logs were lost; the JVM always prints `OutOfMemoryError` before OOMKilled"
    - "The liveness probe failed, so the kubelet killed it with exit 137"
    - "The cgroup killed it when RSS exceeded the limit; the JVM could not log"
    - "The Java heap filled up, so the JVM exited by itself with code 137"
  answer: 2
  why: "OOMKilled means the kernel/cgroup killed it from outside when RSS (heap plus off-heap) exceeded the limit, so the JVM never throws `OutOfMemoryError`. A liveness failure sends SIGTERM first, gives 143 on a clean exit, and is not labeled OOMKilled."
  wrong:
    - "`OutOfMemoryError` appears only when the heap fills. A kernel SIGKILL ends the JVM at once, with no chance to print."
    - "A liveness failure is not reported as OOMKilled; the kubelet sends SIGTERM first, and a clean stop exits with 143."
    - "A full heap makes the JVM throw `OutOfMemoryError`, with a log. Exit 137 means an outside SIGKILL, not a self exit."
---

## Short answer

CrashLoopBackOff only says the container keeps dying and Kubernetes waits longer each time before restarting it. The cause is in the exit code from `kubectl describe pod` and in the previous run's logs.

```mermaid
flowchart TD
  A["kubectl describe pod<br/>Last State, Exit Code"] --> B{"Exit code?"}
  B -->|"1 + stack trace"| C["Config, Secret, DB error"]
  B -->|"137 + OOMKilled"| D["RSS over memory limit"]
  B -->|"143 + probe failed"| E["Liveness too strict"]
  A --> L["kubectl logs --previous"]
```

**3 points to say:**

1. CrashLoopBackOff is a symptom.
2. 137 is SIGKILL, 143 is SIGTERM.
3. OOMKilled differs from `OutOfMemoryError`.

## 1. Reading the previous run's logs with `--previous`

Right now `kubectl logs order-7d9f` prints only the Spring Boot banner from the latest start. The error belongs to the container that died, and you need `--previous` to read it:

```bash
kubectl describe pod order-7d9f   # Last State: OOMKilled, Exit Code: 137
kubectl logs order-7d9f --previous
kubectl get events --sort-by=.lastTimestamp
```

`describe` tells you how the container died, and `events` tells you whether the kubelet killed it.

## 2. Finding the cause from the exit code

| Sign | Common cause |
|---|---|
| Exit 1, error in logs | missing config or Secret, can't reach the DB |
| Exit 137, `OOMKilled` | process memory over the limit |
| Exit 143, event `Liveness probe failed` | probe too strict, slow startup |
| Empty logs, command can't start | wrong `ENTRYPOINT` |
| Only `exec format error` in logs | wrong image architecture |

A liveness failure also ends in 137 when the app misses its shutdown deadline, but the reason won't say `OOMKilled`.

## 3. Why a pod is OOMKilled before the heap is full

Metaspace, thread stacks and direct buffers live outside the heap. With a 1 GiB limit, 800 MiB of heap plus 250 MiB of those makes 1,050 MiB, over the 1,024 limit. The kernel sends SIGKILL and the JVM dies on the spot, before it can throw `OutOfMemoryError`.

Set the heap to about 75% of the limit and measure the rest with Native Memory Tracking. The math is in [Why JVM RSS exceeds -Xmx](https://steelreed.com/en/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).

## Follow-up questions

- **Slow startup keeps getting killed by liveness?** Use a startup probe; liveness doesn't run until it passes.
- **No shell in the image?** `kubectl debug -it order-7d9f --image=busybox --target=app`.
- **Trap:** Raising the memory limit while the app leaks only postpones the next crash. Check whether RSS keeps climbing before you raise it.
