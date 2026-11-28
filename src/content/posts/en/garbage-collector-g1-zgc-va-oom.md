---
title: "Garbage collection in the JVM: G1, ZGC, reading GC logs and diagnosing OutOfMemoryError"
description: "Why a Java app freezes for hundreds of milliseconds or dies with OutOfMemoryError while the heap looks free; how the GC decides what is garbage, choosing Serial, Parallel, G1, ZGC or Shenandoah on JDK 25 with measurements, reading GC logs, the six kinds of OOM, finding memory leaks in production and reviewing AI-proposed JVM flags."
date: 2026-11-19
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [garbage-collection, g1, zgc, outofmemoryerror, heap-dump]
---

:::summary
```mermaid
flowchart LR
  ROOT["GC root"] --> LIVE["Still reachable: kept"]
  ROOT -.-x DEAD["No path left: garbage"]
  LIVE -->|"held forever, not needed"| LEAK["Leak → OutOfMemoryError"]
```

- Garbage is any object with no path from a **GC root**; reference cycles don't save it.
- Most objects die young, so the heap splits into Eden → Survivor → Old; young collections are cheap, old ones expensive.
- G1 (the default) aims for ~200 ms pauses; ZGC (generational-only in JDK 25) pauses under 1 ms and uses more CPU.
- Each kind of OOM names one exhausted memory area; a pod's `OOMKilled` is not a Java OOM.
- Raising `-Xmx` to "fix" a leak only makes the app die later; enable `-XX:+HeapDumpOnOutOfMemoryError`.

**Read on if:** p99 spikes on a schedule, pods get `OOMKilled` or throw `OutOfMemoryError`, or you're about to apply JVM flags an AI suggested.
:::

::::sheet
### What counts as garbage
The JVM doesn't count references. It starts from the **GC roots** and follows every reference; anything it can't reach is garbage, even objects pointing at each other.

- Locals and parameters of running threads
- `static` fields of loaded classes
- Live threads and held monitors
- References from native code (JNI)

### The generational heap
Most objects **die young**, so the heap splits into young and old. Cleaning young is cheap because cost scales with **live** objects, not garbage.

| Area | What happens |
| --- | --- |
| Eden | `new` allocates fast through a TLAB |
| Survivor | Minor GC copies live objects, age +1 |
| Old | Old enough (max 15) gets promoted here |
| Old is full | Mixed GC; if too slow, Full GC |

### Picking a collector
Every collector marks, then frees space; they differ in whether that happens while the app is **stopped** (stop-the-world) or **concurrently**. Pick by goal and decide with a load test.

| Collector | Pause | Fits |
| --- | --- | --- |
| Parallel | Medium, grows with heap | Batch, throughput first |
| G1 (default) | Targets ~200 ms | Most web services |
| ZGC | Under 1 ms | Large heaps, tight SLOs |

### Flags and the GC log
The setting that matters most is **heap size**, then the collector and the pause target. In the log, heap **after GC** growing for hours is a leak sign.

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC \
  -XX:MaxGCPauseMillis=200 \
  -Xlog:gc*:file=/var/log/app/gc.log \
  -XX:+HeapDumpOnOutOfMemoryError \
  -XX:+ExitOnOutOfMemoryError -jar app.jar
```

### The kinds of OutOfMemoryError
The text after the colon tells you **which area ran out**; there are six. `OOMKilled` (exit 137) is the kernel killing a process whose total RSS beat the limit, not a Java OOM.

- `Java heap space`: a leak or loading too much, read the dump
- `Metaspace`: dynamic classes, ClassLoader leak on redeploy
- `direct buffer memory`: Netty, NIO holding native buffers
- `unable to create native thread`: an unbounded thread pool

### Finding a leak in production
Confirm with numbers, take a **heap dump**, open it in Eclipse MAT, find the object with the biggest **retained size** and its path to a GC root.

```mermaid
flowchart TD
  A["Old after GC keeps growing"] --> B["GC.class_histogram twice"]
  B --> C["jcmd GC.heap_dump"]
  C --> D["MAT: Dominator Tree"]
  D --> E["Path to GC Roots"]
  E --> F["Fix code, soak test"]
```

### Remember
- A Java leak is a reference you no longer need.
- G1 balances; ZGC pauses under 1 ms but costs CPU.
- Serial/Parallel/G1 pauses grow with live data; ZGC's don't.
- Always enable `-XX:+HeapDumpOnOutOfMemoryError`.
### Interview points
- How does the GC find garbage? → Walks from GC roots, no reference counting.
- G1 vs ZGC? → G1 stops to copy, ZGC relocates concurrently.
- Free heap but still OOM? → Metaspace, direct buffers, native threads, huge arrays.
### Common mistakes
- Raising `-Xmx` to "fix" a leak: the app just dies later.
- Calling `System.gc()` or hard-setting `-Xmn` for G1.
- Confusing a container's `OOMKilled` with the JVM's `OutOfMemoryError`.
::::

## 1. The problem

An ordering API has a p99 of 120 ms that jumps to 900 ms every 40 minutes. Heap **after GC** grows from 600 MB to 1.7 GB over 6 hours, then the pod dies with `OutOfMemoryError: Java heap space`. Raising `-Xmx` from 2g to 4g: the pod still dies, after 14 hours.

## 2. Key idea

GC can only reclaim what nothing points to. The JVM doesn't count references: it walks from the GC roots (local variables, `static` fields, live threads), marks everything reachable, and the rest is garbage. The tracing and copying done while the app is stopped (**stop-the-world**) is the latency spike, and it scales with **live data**, not with the amount of garbage.

A Java **leak** means **still holding a reference**: a `static Map` used as an unbounded cache, listeners never removed, a `ThreadLocal` never `remove()`d on a pool thread. The sign: heap after GC keeps growing under steady load.

| Collector | Use when | Don't use when |
| --- | --- | --- |
| Serial | 1-CPU containers, tools, CLIs | multi-GB heaps, APIs with SLOs |
| Parallel | batch, ETL: maximum throughput | users are waiting |
| G1 (default) | most web services, heaps from a few GB to tens of GB | pauses of tens of ms already show in p99 |
| ZGC | pauses show in p99, large heaps, 10–20% spare CPU | few cores, CPU already busy |

Measured on JDK 25 (120 MB live data, 512 MB heap): longest G1 pause 33 ms, ZGC 0.006 ms.

### 2.1 Which area does an OOM name?

Read the text **after the colon** first.

- `Java heap space`: a leak, or loading too much at once (unpaginated queries).
- `Metaspace`: unbounded dynamic class generation, a ClassLoader leak on redeploy.
- `Cannot reserve N bytes of direct buffer memory`: Netty or NIO holding direct buffers.
- `unable to create native thread`: too many threads for the OS or container limit.
- `OOMKilled` (exit code 137) is different: the kernel kills the process because **total RSS** exceeds the limit; no stack trace, no heap dump.

## 3. In Java

Few flags, a heap dump on death, a GC log to read later.

```bash
java -XX:MaxRAMPercentage=75 \
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \
     -jar app.jar

# One G1 log line: pause type, heap before->after(committed), pause time
# [0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

`MaxRAMPercentage` leaves ~25% for metaspace, thread stacks and direct buffers. The **after GC** number of mixed/full collections is your live data. Other languages: Go tunes with `GOGC` and `GOMEMLIMIT` and inspects heaps with `pprof`; Node.js has `--max-old-space-size` and heap snapshots.

::::deep[Finding a leak with a heap dump]
1. **Confirm**: heap after GC grows over hours under steady load. High usage that returns to the same level after GC is not a leak.
2. **Quick look**: `jcmd <pid> GC.class_histogram | head -20` twice, a few minutes apart; classes whose instance count grows are suspects.
3. **Heap dump**: `jcmd <pid> GC.heap_dump /dumps/app.hprof` from an instance taken out of the load balancer (it pauses the app for seconds to tens of seconds).
4. **Analyse**: MAT → Dominator Tree. **Retained size** is what would be freed if that object went away. Pick the biggest → Path to GC Roots to see what holds it, e.g. `static CACHE → HashMap → 2 million entries`.
5. **Fix and prove**: bounded caches (Caffeine `maximumSize`, TTL), remove listeners; run a soak test for hours and check old-after-GC stays flat.

Heap dumps **contain real data** (tokens, customer details): encrypt them and delete them when done.
::::

## 4. Working with AI

AI reads GC logs quickly but often suggests JVM flags copied from old blogs. Check each flag against the JDK version and the pod's memory limit.

**Hand to AI:** summarising a GC log into an hourly pause table, diffing two `GC.class_histogram` runs, writing a soak test.

**Check in AI-written code:**

- [ ] No removed or redundant flags: `UseConcMarkSweepGC`, `PermSize`, `PrintGCDetails`, `ZGenerational`.
- [ ] Heap plus off-heap stays below the pod limit; use `MaxRAMPercentage`.
- [ ] No `-Xmn` or `NewRatio` with G1.
- [ ] `HeapDumpPath` points at a writable volume, alongside `ExitOnOutOfMemoryError`.
- [ ] A collector change comes with before/after numbers (p99, CPU, throughput).

## 5. Exercises

### Exercise 1: Review a JVM config

Pod limit 2 GiB, JDK 25. The AI wrote the flags below, saying "tuned for a 2 GiB container, low pauses, heap dumps on". Find the bugs and fix them.

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC -Xmn512m -XX:MaxGCPauseMillis=50 \
     -XX:+ZGenerational -XX:+PrintGCDetails \
     -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
```

::::deep[Solution to Exercise 1]
- `-Xmx2g` equals the limit: heap plus metaspace, thread stacks and direct buffers exceed 2 GiB and the pod is `OOMKilled` with no heap dump. Use `-XX:MaxRAMPercentage=75`.
- `-Xmn512m` stops G1 from resizing the young generation, so `MaxGCPauseMillis=50` can't be met; drop `-Xmn`.
- `-XX:+ZGenerational` is pointless (this is G1, and the flag is obsolete since JDK 24); `-XX:+PrintGCDetails` is gone, use `-Xlog:gc*`.
- Missing a `HeapDumpPath` on a writable volume (the dump is lost when the pod restarts) and `-XX:+ExitOnOutOfMemoryError`.
- Proof: load test with a 2 GiB limit, compare RSS (`kubectl top pod`) to the limit and p99 pauses before/after.
::::

### Exercise 2: Read an incident

After deploying an "in-memory exchange rate cache", old-after-GC grows from 500 MB to 1.6 GB in 5 hours under steady load. The G1 log shows `Pause Full` every 3 minutes; `java.util.HashMap$Node` in the histogram grows from 1.2 to 1.9 million in 10 minutes. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** a memory leak (heap after GC grows steadily under steady load); the suspect is the new cache's unbounded map.
- **15 minutes:** take a heap dump from an instance pulled out of the load balancer, then roll back to save traffic. Don't raise `-Xmx`: it only delays the crash.
- **Root fix:** MAT → Dominator Tree → Path to GC Roots confirms a `static` map holds the entries. Replace it with Caffeine using `maximumSize` and a TTL, soak test for hours, and alert when old-after-GC exceeds 70% of the heap.
::::

## Summary

- Garbage has no path from a GC root; a leak is a reference you no longer need but still hold.
- Pauses scale with live data; G1 by default, ZGC when pauses show in p99 and CPU is spare.
- Heap after GC growing over hours means a leak.
- Read the text after the OOM colon; `OOMKilled` is the kernel, not the JVM.
- Find leaks with heap dumps and retained size, not by raising `-Xmx`.

Read more: [JVM memory areas and ClassLoaders](/en/posts/jvm-vung-nho-va-classloader).

## Useful phrases for interviews

- "Java uses **reachability from GC roots**, so cycles are collected; a leak is a **reference we forgot to drop**."
- "Young collections are cheap because their cost scales with the **live set**, not the garbage."
- "G1 is my **default**; I'd move to **ZGC** if GC pauses show up in our p99 and we have CPU headroom."
- "The number I watch is **old generation after GC**; if it keeps climbing, I suspect a leak."
- "The text after the colon in an OutOfMemoryError tells me **which memory area** ran out."
- "**OOMKilled is the kernel**, not the JVM; that's total RSS, not the heap."
- "I always run with **HeapDumpOnOutOfMemoryError and ExitOnOutOfMemoryError** in production."
- "In MAT I sort the dominator tree by **retained size** and follow the **path to GC roots**."
