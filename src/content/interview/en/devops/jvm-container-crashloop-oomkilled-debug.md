---
title: "A Spring Boot pod is in CrashLoopBackOff or restarts with exit code 137. How do you investigate?"
level: senior
access: pro
order: 450
subtopic: kubernetes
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
---

## Short answer

**CrashLoopBackOff** only says the container keeps dying and the kubelet **waits longer and longer** before restarting it; the cause is in the **exit code and the previous run's logs**. Start with `kubectl describe pod` and `kubectl logs --previous`.

```mermaid
flowchart TD
  A["kubectl describe pod<br/>Last State, Exit Code"] --> B{"Exit code?"}
  B -->|"1 + stack trace"| C["Config, Secret, DB error"]
  B -->|"137 + OOMKilled"| D["RSS over memory limit"]
  B -->|"143 + probe failed"| E["Liveness too strict"]
  A --> L["kubectl logs --previous"]
```

**3 points to say:**

1. CrashLoopBackOff is a **symptom**; read the **exit code**, **events** and **`--previous`** logs.
2. **137 = SIGKILL**: OOMKilled or past the grace period; a failed liveness probe sends **SIGTERM first**, and a clean shutdown gives **143**.
3. **OOMKilled** is the kernel/cgroup killing from outside, unlike the JVM's `OutOfMemoryError`; heap at **~75% of the limit**, measure off-heap with **NMT**.

## 1. Which commands do you start with?

```bash
kubectl describe pod order-7d9f   # Last State: Terminated, Reason: OOMKilled, Exit Code: 137
kubectl logs order-7d9f --previous
kubectl get events --sort-by=.lastTimestamp
```

## 2. How do you read the signs?

| Sign | Common cause |
|---|---|
| Exit 1, stack trace in logs | Bad config, missing env var/Secret, can't reach the DB |
| Exit 137, `OOMKilled` | RSS over the limit (heap + off-heap) |
| Exit 143 (or 137 if it doesn't stop within the grace period), `Liveness probe failed` event | Probe too strict, slow startup, long GC pauses |
| Exit 143, no probe event | Got SIGTERM (deploy, scale down, eviction), normal shutdown |
| Empty logs | Wrong `ENTRYPOINT`, wrong image architecture (arm64/amd64), missing permissions |

## 3. OOMKilled with nothing in the logs?

- **The kernel kills it from outside**, so the JVM can't log anything; this differs from `java.lang.OutOfMemoryError` (heap full, logged).
- Compare max heap with the limit (**~75% of the limit**) and measure **off-heap** with Native Memory Tracking (NMT). How to size it is in [Why is a JVM's RSS larger than -Xmx](/en/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).
- Memory **growing steadily over time** suggests a leak: heap dumps (`-XX:+HeapDumpOnOutOfMemoryError` to a volume), or `ExitOnOutOfMemoryError` to die cleanly instead of limping on.

## 4. Debugging a container without a shell?

Distroless images have no shell: `kubectl debug -it pod --image=busybox --target=app` attaches an **ephemeral container** sharing the process namespace.

## Follow-up questions

- **Slow startup keeps getting killed by liveness?** Use a **startup probe**.
- **What to alert on?** Restart counts, and `container_memory_working_set_bytes` against the limit.
- **Trap:** "Just raise the memory limit." If it's a leak, that only delays the next death.
