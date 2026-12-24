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

**CrashLoopBackOff** only says the container keeps dying and Kubernetes **waits longer and longer** before restarting it; the cause lies in **the exit code and the previous run's logs**. Start with `kubectl describe pod` and `kubectl logs --previous`.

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

## 1. Which commands first?

Like a car that keeps stalling: don't just restart it, read the warning light (exit code) and last trip's black box (`--previous` logs).

```bash
kubectl describe pod order-7d9f   # Last State: OOMKilled, Exit Code: 137
kubectl logs order-7d9f --previous
kubectl get events --sort-by=.lastTimestamp
```

## 2. How do you read the signs?

| Sign | Common cause |
|---|---|
| Exit 1, error in logs | missing config or Secret, can't reach the DB |
| Exit 137, `OOMKilled` | process memory over the limit |
| Exit 143, event `Liveness probe failed` | probe too strict, slow startup |
| Empty logs | wrong `ENTRYPOINT`, wrong image architecture |

## 3. OOMKilled with no error in the logs?

- **The kernel kills it from outside** when total memory (heap + off-heap) exceeds the limit, so the JVM never throws `OutOfMemoryError`.
- Set the heap to about **75% of the limit** and measure off-heap memory with Native Memory Tracking. The math is in [Why JVM RSS exceeds -Xmx](https://steelreed.com/en/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).

## Follow-up questions

- **Slow startup keeps getting killed by liveness?** Use a **startup probe**.
- **No shell in the image?** `kubectl debug -it pod --image=busybox --target=app`.
- **Trap:** "Raise the memory limit and you're done." If memory leaks, that only delays the next crash.
