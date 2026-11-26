---
title: "A Spring Boot pod is in CrashLoopBackOff or restarts with exit code 137. How do you investigate?"
level: senior
access: pro
order: 200
tags: [kubernetes, debugging, jvm, oom]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [kubernetes-requests-limits-jvm-hpa, kubernetes-readiness-liveness-probes, dockerfile-spring-boot-best-practices]
---

## Short answer

CrashLoopBackOff only says the container keeps dying and the kubelet is backing off between restarts; the cause is in the exit code and the previous run's logs. Exit 137 means death by SIGKILL: usually OOMKilled because RSS exceeded the memory limit, or killed after the grace period, or a failing liveness probe. Start with `kubectl describe pod` (Last State, Reason, Events) and `kubectl logs --previous`.

## Deep dive

### Procedure

```bash
kubectl describe pod order-7d9f   # Last State: Terminated, Reason: OOMKilled, Exit Code: 137
kubectl logs order-7d9f --previous
kubectl get events --sort-by=.lastTimestamp
```

| Symptom | Common cause |
|---|---|
| Exit 1, stack trace in logs | Bad config, missing env var/Secret, cannot reach the DB |
| Exit 137, `OOMKilled` | RSS over the limit (heap + off-heap) |
| Exit 137, not OOMKilled, `Liveness probe failed` event | Aggressive probe, slow startup, long GC pauses |
| Exit 143 | Received SIGTERM, normal shutdown |
| Empty logs | Wrong `ENTRYPOINT`, wrong image architecture (arm64/amd64), permissions |

### OOMKilled with no error in the logs

The kernel kills the process from outside, so the JVM cannot log anything; this is different from `java.lang.OutOfMemoryError` (heap full, logged). Check:

- Compare `MaxRAMPercentage`/`-Xmx` with the limit; heap at 75% of the limit is a sensible ceiling.
- Measure off-heap with Native Memory Tracking (`-XX:NativeMemoryTracking=summary`, `jcmd 1 VM.native_memory`): metaspace, thread stacks, direct buffers (Netty), code cache.
- Memory that grows over time suggests a leak; take a heap dump (`-XX:+HeapDumpOnOutOfMemoryError` to a volume) or use `ExitOnOutOfMemoryError` to die cleanly instead of limping on.

### Debugging containers without a shell

Distroless images have no shell: `kubectl debug -it pod --image=busybox --target=app` attaches an ephemeral container sharing the process namespace.

## Tips & follow-ups

- Strong signal: clearly separate OOMKilled (cgroup, exit 137) from `OutOfMemoryError` (JVM, with a stack trace).
- A startup probe fixes the "slow startup killed by liveness" loop.
- Alert on restart counts and on `container_memory_working_set_bytes` relative to the limit.
- **Common misconception:** raising the memory limit fixes it; with a leak it only delays the next death.
