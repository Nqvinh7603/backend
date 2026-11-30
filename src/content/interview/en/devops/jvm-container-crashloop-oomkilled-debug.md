---
title: "A Spring Boot pod is in CrashLoopBackOff or restarts with exit code 137. How do you investigate?"
level: senior
access: pro
order: 450
subtopic: kubernetes
tags: [kubernetes, debugging, jvm, oom]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-requests-limits-jvm-hpa, kubernetes-readiness-liveness-probes, dockerfile-spring-boot-best-practices]
---

## Short answer

**CrashLoopBackOff** only says the container keeps dying and the kubelet is **waiting longer and longer** before restarting it; the cause lies in **the exit code and the previous run's logs**. **Exit 137** means death by SIGKILL: usually **OOMKilled** because RSS exceeded the memory limit, or still running after `terminationGracePeriodSeconds`. A failing liveness probe makes the kubelet send **SIGTERM** first: a JVM that shuts down cleanly exits **143**, and it only becomes 137 if the grace period runs out. Start with `kubectl describe pod` and `kubectl logs --previous`.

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
- Compare `MaxRAMPercentage`/`-Xmx` with the limit: max heap at **~75% of the limit** is reasonable.
- Measure **off-heap** with Native Memory Tracking (`-XX:NativeMemoryTracking=summary`, `jcmd 1 VM.native_memory`): metaspace, thread stacks, direct buffers (Netty), code cache.
- Memory **growing steadily over time** suggests a leak: heap dumps (`-XX:+HeapDumpOnOutOfMemoryError` to a volume), or `ExitOnOutOfMemoryError` to die cleanly instead of limping on.

## 4. Debugging a container without a shell?

Distroless images have no shell: `kubectl debug -it pod --image=busybox --target=app` attaches an **ephemeral container** sharing the process namespace.

## Summary

- CrashLoopBackOff is a symptom; look at the exit code and `--previous` logs.
- 137 = SIGKILL: OOMKilled or grace period exceeded; a liveness failure sends SIGTERM, a clean shutdown is 143.
- OOMKilled is the cgroup, unlike the JVM's OutOfMemoryError.
- Heap ~75% of the limit; measure off-heap with NMT.

## Follow-up questions

- **Slow startup keeps getting killed by liveness?** Use a **startup probe**.
- **What to alert on?** Restart counts, and `container_memory_working_set_bytes` against the limit.
- **Trap:** "Just raise the memory limit." If it's a leak, that only delays the next death.

::::deep[Why heap at 75% of the limit, not 100%]
JVM RSS = heap + metaspace + thread stacks (~1 MB per platform thread) + code cache + direct buffers + GC and JIT memory. With heap at 100% of the limit, off-heap usage pushes RSS over and the cgroup kills the process even though the heap has room. 75% is a starting point; services with many threads or Netty direct buffers may need less, so measure with NMT and adjust.
::::
