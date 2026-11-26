---
title: "Why is a JVM's RSS larger than -Xmx? How do you size the memory limit for a Java service on Kubernetes?"
level: senior
access: pro
order: 90
tags: [kubernetes, container, native-memory, oom]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, virtual-memory-page-cache-linux, g1-vs-zgc-gc-tuning]
---

## Short answer

`-Xmx` only caps the heap. The process RSS also includes metaspace, the code cache, every thread's stack, GC internals (remembered sets, mark bitmaps), direct buffers, native libraries and malloc slack. A service with a 1 GB heap typically has a 1.4–1.8 GB RSS. Keep two failures apart: an `OutOfMemoryError` is thrown by the JVM when a JVM-managed area runs out, the app keeps running and you get a stack trace; `OOMKilled` is the kernel (cgroup) killing the process with SIGKILL when total RSS exceeds the container's memory limit, with no Java log at all, and the pod restarts with exit code 137.

## Deep dive

### Estimating memory
| Component | Example |
|---|---|
| Heap (`-Xmx`) | 1,500 MB |
| Metaspace + code cache | 150 + 50 MB |
| Thread stacks (200 threads × ~1 MB, usually less in practice) | ~100 MB |
| GC overhead (G1 ~5–10% of heap) | 100 MB |
| Direct/Netty buffers, native libs | 100 MB |
| **Total RSS** | **~2,000 MB** → limit 2.2–2.5 GiB |

```text
-XX:MaxRAMPercentage=70 -XX:MaxMetaspaceSize=256m -XX:MaxDirectMemorySize=256m
-XX:NativeMemoryTracking=summary   # check: jcmd <pid> VM.native_memory summary
```

### Process
1. Use `MaxRAMPercentage` at 60–75% instead of a hard `-Xmx`, so the heap follows the container limit (the JVM is container-aware since Java 10/8u191).
2. Set memory `requests` = `limits` to avoid eviction and unpredictable behaviour.
3. Load test, measure steady-state RSS with NMT and `container_memory_working_set_bytes`, and leave 10–20% headroom.
4. Cap areas with no default ceiling: metaspace, direct memory, thread counts.

If a pod is OOMKilled while the heap isn't full, suspect a native leak (glibc malloc arenas, set `MALLOC_ARENA_MAX=2`), unbounded thread growth, or direct buffers.

## Tips & follow-ups

- Bonus points: page cache for files the container reads/writes also counts towards the cgroup, but it's reclaimable.
- Follow-up: "How do CPU limits affect the JVM?" → GC threads, JIT threads and `availableProcessors()` are derived from the CPU quota; too low a limit causes throttling and slow GC.
- Don't give Java pods swap: the GC touches the whole heap, and swapped-out pages make pauses explode.
- **Common misconception:** set `-Xmx` equal to the memory limit. That guarantees an OOMKill, because non-heap memory has no room left.
