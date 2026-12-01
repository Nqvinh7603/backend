---
title: "Why is a JVM's RSS larger than -Xmx? How do you size the memory limit for a Java service on Kubernetes?"
level: senior
access: pro
order: 330
subtopic: production-troubleshooting
tags: [kubernetes, container, native-memory, oom]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, virtual-memory-page-cache-linux, g1-vs-zgc-gc-tuning]
quiz:
  question: "A pod with a 1 GiB limit runs `-Xmx1g` and gets `OOMKilled` (exit 137) with no `OutOfMemoryError` in the log. Why?"
  options:
    - "The heap filled up, so the JVM exited with code 137 before logging"
    - "Kubernetes killed the pod because CPU was throttled too long"
    - "The GC log filled the disk, so the container stopped"
    - "Off-heap memory (metaspace, stacks, buffers) pushes RSS over the limit"
  answer: 3
  why: "`-Xmx` only caps the heap; off-heap memory pushes RSS past the limit and the kernel kills the process, so Java logs nothing. Size the heap at 60–75% of the limit (`MaxRAMPercentage`) to leave headroom."
---

## Short answer

**`-Xmx` limits only the heap**; RSS also includes **metaspace, code cache, every thread's stack, GC structures, direct buffers, native libraries**, so a 1 GB heap usually means **1.4–1.8 GB** RSS. When RSS exceeds the container limit, the kernel **kills it with SIGKILL**: **`OOMKilled`**, exit code **137**.

```mermaid
flowchart TD
  H["Heap 60–75%<br/>MaxRAMPercentage"] --> N["+ metaspace, stacks,<br/>GC, direct buffers"]
  N --> R["Real RSS<br/>measured with NMT"]
  R -->|"over the limit"| K["Kernel SIGKILL<br/>OOMKilled, exit 137"]
  R -->|"+ 10–20% headroom"| L["Memory limit<br/>requests = limits"]
```

**3 points to say:**

1. **RSS = heap + a lot outside the heap**; a 1 GB heap usually means **1.4–1.8 GB** RSS.
2. **`OOMKilled`** is the kernel killing the process, **exit 137**, no Java log; unlike **`OutOfMemoryError`**, raised by the JVM while the app lives on.
3. **`MaxRAMPercentage` 60–75%**, **`requests` = `limits`**, leave headroom; cap metaspace, direct memory, thread count; measure with **NMT**.

## 1. What makes up RSS?

| Component | Example |
|---|---|
| Heap (`-Xmx`) | 1,500 MB |
| Metaspace + code cache | 150 + 50 MB |
| Thread stacks (200 threads × ~1 MB, usually less in practice) | ~100 MB |
| GC overhead (G1 ~5–10% of heap: remembered sets, mark bitmaps) | 100 MB |
| Direct/Netty buffers, native libs, malloc slack | 100 MB |
| **Total RSS** | **~2,000 MB** → limit 2.2–2.5 GiB |

## 2. How does `OutOfMemoryError` differ from `OOMKilled`?

| Criterion | `OutOfMemoryError` | `OOMKilled` |
|---|---|---|
| Caused by | the JVM | the kernel (cgroup) |
| When | a JVM-managed area runs out | total RSS exceeds the memory limit |
| Trace | stack trace, app still alive | no Java log, pod restarts, exit 137 |

## 3. What's the process for sizing the memory limit?

1. **`MaxRAMPercentage` at 60–75%** instead of a hard `-Xmx`, so the heap follows the container limit (the JVM is container-aware since Java 10/8u191).
2. **`requests` = `limits`** for memory: avoids eviction and unpredictable behavior.
3. **Load test**, measure steady RSS with NMT and `container_memory_working_set_bytes`, keep **10–20% headroom**.
4. **Bound the areas with no default limit**: metaspace, direct memory, thread count.

```text
-XX:MaxRAMPercentage=70 -XX:MaxMetaspaceSize=256m -XX:MaxDirectMemorySize=256m
-XX:NativeMemoryTracking=summary   # check: jcmd <pid> VM.native_memory summary
```

## 4. OOMKilled but the heap isn't full: what do you suspect?

- **A native leak**: glibc malloc arenas; try `MALLOC_ARENA_MAX=2`.
- **Unbounded thread growth**.
- **Unbounded direct buffers**.

## Follow-up questions

- **Does page cache count toward the cgroup?** Yes, the page cache of files the container reads/writes counts, but it is reclaimable.
- **How does a CPU limit affect the JVM?** GC threads, JIT threads and `availableProcessors()` follow the CPU quota; a limit that's too low causes throttling and slow GC.
- **Can a Java pod use swap?** No: the GC touches the whole heap, and swapped-out pages make pauses explode.
- **Trap:** "Set `-Xmx` equal to the memory limit." That guarantees OOMKilled, because non-heap memory has no room.
