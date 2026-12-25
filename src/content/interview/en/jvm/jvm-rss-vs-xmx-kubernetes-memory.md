---
title: "Why is a JVM's RSS larger than -Xmx? How do you size the memory limit for a Java service on Kubernetes?"
level: senior
access: max
order: 360
subtopic: production-troubleshooting
tier: extended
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
  wrong:
    - "A full heap makes the JVM throw `OutOfMemoryError`, with a log; exit 137 means the kernel sent `SIGKILL`."
    - "CPU throttling only slows the app and never kills the pod; `OOMKilled` means memory went over the limit."
    - "A full disk gets the pod evicted for another reason, not `OOMKilled` with exit 137."
---

## Short answer

**`-Xmx` only limits the heap**; real memory (RSS) also holds metaspace, stacks and GC data. A 1 GB heap often uses **1.4–1.8 GB**. Over the limit means **OOMKilled**, exit **137**.

```mermaid
flowchart TD
  H["Heap 60–75%<br/>MaxRAMPercentage"] --> N["+ metaspace, stacks,<br/>GC, direct buffers"]
  N --> R["Real RSS<br/>measured with NMT"]
  R -->|"over the limit"| K["Kernel SIGKILL<br/>OOMKilled, exit 137"]
  R -->|"+ 10–20% headroom"| L["Memory limit<br/>requests = limits"]
```



**3 points to say:**

1. RSS = heap + much outside it.
2. OOMKilled comes from the kernel, no Java log.
3. Heap at 60–75% of the limit.

## 1. What makes up RSS?

Like renting a warehouse: the storage floor (heap) is not everything; there are aisles, desks and lockers too.

| Part | Example |
|---|---|
| Heap (`-Xmx`) | 1,500 MB |
| Metaspace + JIT-compiled code | 200 MB |
| Stacks of 200 threads | ~100 MB |
| GC structures, off-heap buffers | ~200 MB |
| **Total** | **~2,000 MB** → limit 2.2–2.5 GiB |

## 2. `OutOfMemoryError` vs `OOMKilled`?

| | `OutOfMemoryError` | `OOMKilled` |
|---|---|---|
| Caused by | the JVM | the kernel |
| When | one JVM area runs out | total RSS exceeds the limit |
| Trace | a stack trace | no log, pod restarts, exit 137 |

## 3. How do you set the limit?

```text
-XX:MaxRAMPercentage=70          # heap = 70% of the container limit
-XX:MaxMetaspaceSize=256m -XX:MaxDirectMemorySize=256m
-XX:NativeMemoryTracking=summary # check: jcmd <pid> VM.native_memory summary
```

Set memory `requests` equal to `limits`, load test, then add 10–20% headroom.

## Follow-up questions

- **OOMKilled while the heap isn't full?** Suspect an ever-growing thread count, off-heap buffers, or glibc malloc (try `MALLOC_ARENA_MAX=2`).
- **Can a Java pod use swap?** No; the GC touches the whole heap, and swapped pages make pauses explode.
- **Trap:** "Set `-Xmx` equal to the memory limit." That guarantees OOMKilled, because nothing is left for off-heap memory.
