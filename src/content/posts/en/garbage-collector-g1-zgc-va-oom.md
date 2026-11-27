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
  ROOT["GC root"] --> LIVE["Reachable object: kept"]
  ROOT -.-x DEAD["Unreachable: garbage"]
  LIVE -->|"held but not needed"| LEAK["Leak → OutOfMemoryError"]
```

- Garbage is any object with no path from a GC root; reference cycles don't keep anything alive.
- Most objects die young, so the heap is Eden → Survivor → Old; young is cheap, old expensive.
- G1 (the default) targets ~200 ms pauses; ZGC (generational only on JDK 25) stays under 1 ms but costs more CPU.
- Six kinds of OOM point at six exhausted areas; an `OOMKilled` pod is not a Java OOM.
- Raising `-Xmx` to "fix" a leak only makes the app die later; enable `-XX:+HeapDumpOnOutOfMemoryError`.

**Read on if:** your p99 has periodic spikes, pods get `OOMKilled` or throw `OutOfMemoryError`, or you're about to apply JVM flags an AI suggested.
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

## 1. The real problem

An order API has a p99 of 120 ms, but every 40 minutes it jumps to 900 ms. Heap **after GC** grows from 600 MB to 1.7 GB over 6 hours, then the pod dies with `OutOfMemoryError: Java heap space`. Raising `-Xmx` from 2g to 4g: the pod still dies, after 14 hours.

## 2. Why the app freezes and still runs out of memory

**Key idea:** the GC can only free what nothing points to; to find that it must trace live objects, and the tracing or copying it does while the app is stopped is the latency spike.

The JVM doesn't count references. It starts from the **GC roots** (locals, `static` fields, live threads), marks everything it can reach, and the rest is garbage, even two objects pointing at each other. Most objects die young, so the heap is split by generation:

```mermaid
flowchart LR
  NEW["new Object()"] --> EDEN["Eden"]
  EDEN -->|"Minor GC: survives"| SUR["Survivor (age +1)"]
  SUR -->|"old enough / no room"| OLD["Old"]
  EDEN -->|"dies young: dropped"| FREE["Freed"]
  OLD -->|"Mixed/Major GC"| FREE
  OLD -->|"full, GC can't help"| OOM["OutOfMemoryError"]
  OOM --> DUMP["Heap dump → MAT"]
```

| Symptom | Root cause |
| --- | --- |
| Periodic p99 spikes | stop-the-world (STW) pauses while copying live objects; they scale with **live data**, not garbage |
| Old fills up under steady load | a **memory leak**, or medium-lived objects promoted too early |
| OOM with free heap | metaspace, direct buffers or OS threads ran out |

A Java leak isn't a forgotten `free`, it's **a reference you still hold**: an unbounded `static Map` used as a cache, listeners never removed, a `ThreadLocal` not `remove()`d on a pool thread. Go, .NET and Node.js have GCs too and leak the same way. The JVM's memory areas are in [the memory areas and ClassLoader post](/en/posts/jvm-vung-nho-va-classloader).

::::deep[All GC roots, TLABs, promotion and premature promotion]
GC roots include:

- Locals and parameters in the frames of every running thread.
- `static` fields of loaded classes (through the `Class` object and its ClassLoader).
- Live threads and held monitors (`synchronized`).
- References from native code (JNI global refs).

| Step | What happens |
| --- | --- |
| Allocation | Each thread has a TLAB (thread-local allocation buffer, its own slice of Eden): `new` is a pointer bump, no lock |
| Minor GC | Eden fills: brief pause, live objects copied into the empty Survivor and age by one; Eden ends up unfragmented |
| Promotion | After `MaxTenuringThreshold` (default 15) collections, or when Survivor is full: move to Old |
| Old fills up | G1 runs mixed GCs (young plus part of old); if it can't keep up, a Full GC stops everything |

:::pitfall[Premature promotion: medium-lived objects fill the old generation]{level=senior}
"Medium-lived" objects (a session of a few minutes, a batch in progress, the buffer of a slow request) survive a few minor GCs and get promoted to old. They die there and are only reclaimed by expensive collections. Sign in the GC log: old grows steadily under a constant load, mixed/full GCs get more frequent.

The right approach: fix the code first (bound caches, don't hold large buffers across requests, paginate instead of loading everything), and only resize the young generation when the log proves it. With G1, don't pin `-Xmn`, because it disables G1's resizing of young to meet the pause target.
:::
::::

::::deep[When to use soft, weak and phantom references]
:::til[Four kinds of references: strong, soft, weak, phantom]{level=mid}
- **Strong** (the normal kind): held means kept.
- **Soft** (`SoftReference`): cleared only when the heap is nearly exhausted. Once used for caches, now rarely recommended because it's unpredictable; a size-bounded cache (Caffeine) is better.
- **Weak** (`WeakReference`, `WeakHashMap`): cleared at the next GC if only weak refs remain. Use it to attach side data to an object without extending its life. Trap: `WeakHashMap` is weak in its **keys**; a value that points back to its key is never cleared.
- **Phantom** (`PhantomReference`, the basis of `Cleaner`): only signals "the object is dead" so native resources can be released. Replaces `finalize()` (deprecated for removal since JDK 18).
:::
::::

## 3. Mental model

**Key idea:** pick the collector by goal (latency, throughput, memory); size the heap first, and every other flag needs a GC log to justify it.

Order: fix leaks in code → heap size → collector → pause target. On an OOM, read the text **after the colon** first: it names the area that ran out.

| Collector | Use when | Don't use when |
| --- | --- | --- |
| Serial | 1-CPU containers, tools, CLIs | multi-GB heaps, APIs with an SLO |
| Parallel | batch, ETL | a user is waiting |
| G1 (default) | most web services, heaps of a few GB to tens of GB | pauses of tens of ms already show in p99 |
| ZGC | pauses show in p99, large heaps (up to 16 TB), 10–20% spare CPU | few cores, CPU already busy |
| Shenandoah | same niche as ZGC, in OpenJDK builds that ship it | Oracle JDK (not included) |

Measured on JDK 25 (120 MB live data, 512 MB heap): longest G1 pause 33 ms, ZGC 0.006 ms. Serial/Parallel/G1 pauses grow with live data, ZGC's don't.

## 4. In Java

**Key idea:** few flags, read one GC log line, recognise the six OOM messages and know the leak-hunting steps.

```bash
# Fixed heap (no time spent resizing); ExitOnOutOfMemoryError so the orchestrator restarts it
java -Xms2g -Xmx2g \
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \
     -jar app.jar

# One G1 log line: pause type, heap before->after(committed), pause time
# [0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

In a container, use `-XX:MaxRAMPercentage` instead of a hard `-Xmx` (see [the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm)). Dashboard (Micrometer ships `jvm.gc.pause`, `jvm.memory.used`): p99 and max pause, % of CPU in GC, old after GC.

The six OOM messages: `Java heap space`, `GC overhead limit exceeded`, `Metaspace`, `Cannot reserve N bytes of direct buffer memory`, `unable to create native thread`, `Requested array size exceeds VM limit`. `OOMKilled` (exit code 137) is different: the kernel kills the process because **total RSS** beat the limit, no stack trace, no heap dump.

Finding a leak: `GC.class_histogram` twice → `GC.heap_dump` → MAT sorted by **retained size** → Path to GC Roots → fix, then soak test. A heap dump **contains real data**: encrypt it, delete it when done.

Other languages: Go tunes its GC with `GOGC`, `GOMEMLIMIT` and inspects the heap with `pprof`; .NET has gen 0/1/2 and `dotnet-dump`; Node.js has `--max-old-space-size` and heap snapshots.

::::deep[How each collector works, and the full measurements]
| Collector | Idea | Pause | Good for |
| --- | --- | --- | --- |
| Serial (`-XX:+UseSerialGC`) | one GC thread, stops everything | long on large heaps | 1-CPU containers, heaps of a few hundred MB, tools, CLIs |
| Parallel (`-XX:+UseParallelGC`) | many GC threads, still stops everything | medium, grows with the heap | batch, ETL: maximum throughput, pauses tolerated |
| G1 (`-XX:+UseG1GC`, default) | regions; concurrent marking of old; copies the most-garbage regions first | target `MaxGCPauseMillis=200` | most web services, heaps of a few GB to tens of GB |
| ZGC (`-XX:+UseZGC`) | marks, copies and relocates concurrently using load barriers and colored pointers | under 1 ms, nearly independent of heap size | latency-sensitive APIs, large heaps (up to 16 TB) |
| Shenandoah (`-XX:+UseShenandoahGC`) | concurrent relocation (Red Hat), in many OpenJDK builds, not in Oracle JDK | very short | same niche as ZGC |

CMS (Concurrent Mark Sweep) was deprecated in JDK 9 and removed in JDK 14. G1 has been the default since JDK 9 (Java 8 defaulted to Parallel GC). Up to JDK 25, the JVM still picks Serial instead of G1 when the machine (or container) has fewer than 2 CPUs or less than about 1.8 GB of RAM; from JDK 27 (JEP 523) G1 is the default everywhere. Check with `java -XX:+PrintFlagsFinal -version | grep Use.*GC`.

Experiment: a program keeps about 120 MB of live data (a sliding window) and keeps creating garbage, fixed 512 MB heap, JDK 25, 10-core machine, three runs per collector. `maxGap` is the longest stall the application thread observed.

| Collector | Run time | maxGap | Longest pause in the GC log |
| --- | --- | --- | --- |
| Serial | 708–827 ms | 19–48 ms | 35 ms |
| Parallel | 803–890 ms | 20–22 ms | 19 ms |
| G1 | 797–1278 ms | 33 ms | 33 ms |
| ZGC (generational) | 367–389 ms | 4.8 ms | 0.006 ms |

Read the numbers carefully: this is a small synthetic load on a machine with idle cores. ZGC is fastest here because it uses the spare cores to collect concurrently. On a machine with few cores or busy CPUs, ZGC competes with the app and throughput is usually a few percent below G1/Parallel. ZGC's pauses are measured in microseconds, yet the app still saw ~5 ms gaps from thread scheduling and allocations waiting on GC.
::::

::::deep[ZGC, Shenandoah and G1 across versions up to JDK 27]
- JDK 11: experimental ZGC. JDK 15: production-ready. JDK 21: generational mode added (`-XX:+ZGenerational`). JDK 23: generational is the default. JDK 24 (JEP 490): the non-generational mode is gone; `-XX:+ZGenerational` is an obsolete flag, the JVM only prints a warning and ignores it. Material saying "ZGC pauses < 10 ms, Java 11+" describes the first version; today's pauses are usually below 1 ms.
- JDK 25 (JEP 521): generational Shenandoah becomes a product feature (`-XX:ShenandoahGCMode=generational`); the default is still single-generation.
- JDK 25 (JEP 519): compact object headers become a product feature, enabled with `-XX:+UseCompactObjectHeaders`; object headers on 64-bit shrink from 96 to 64 bits, so heaps get smaller with every collector. JDK 27 (JEP 534) turns them on by default.
- JDK 26 (JEP 522): G1 needs less synchronization between application and GC threads and has smaller write barriers, raising throughput with no flag changes.
- **Colored pointers**: a few bits of every 64-bit reference record its state (marked, relocated or not).
- **Load barrier**: whenever the app loads a reference from the heap, a small piece of code checks its color; if the object has moved, the barrier fixes the reference on the spot. That's how the GC relocates objects while the app runs.
- The cost: the barrier spends a few percent of CPU on every reference load, and concurrent GC threads take extra cores. If allocation outruns reclamation, allocating threads are blocked (an allocation stall, logged as `Allocation Stall`); the fix is more heap or less allocation.
- G1 uses a write barrier (recording old-to-young references in remembered sets) and still stops the app while copying regions. That's why G1 pauses grow with the live data in the chosen regions.
::::

::::deep[G1 or ZGC for a Spring Boot service]
:::tradeoff[G1 or ZGC for a Spring Boot service]{level=senior}
| Pick | When |
| --- | --- |
| **G1** | Default: good throughput, little extra CPU; pauses of tens to a hundred ms are fine for a p99 SLO of a few hundred ms |
| **ZGC** | GC pauses clearly show in p99/p999, heaps of tens of GB, tight SLOs; budget 10–20% spare CPU |
| **Parallel** | Batch jobs that only care about total run time |

Decide with a load test ([performance testing](/en/posts/performance-test-load-stress-soak)): compare p99, CPU and throughput.
:::

- **G1** is the sensible default: good throughput, little extra CPU, and pauses of tens to a hundred ms are fine for most APIs with a p99 SLO of a few hundred ms. Rarely needs tuning beyond heap size.
- **ZGC** is worth switching to when GC pauses clearly show in p99/p999 (the GC log lines up with latency spikes), the heap is large (tens of GB) or the SLO is tight (payments, trading, gateways). Budget 10–20% spare CPU and heap headroom so the GC keeps up.
- **Parallel** for batch jobs that only care about total run time.
- Decide with numbers: load test each GC, compare p99 latency, CPU and throughput; don't switch because "someone said it's faster".
::::

::::deep[Reading GC logs, and flags to drop]
| Part | Meaning |
| --- | --- |
| `Pause Young (Normal)` | Minor GC; `Pause Young (Mixed)` also cleaned old regions; `Pause Full` stopped everything and is worth worrying about |
| `219M->147M(512M)` | Heap used before → after (committed heap). The **after** number of mixed/full GCs is your live data; if it keeps rising over hours, suspect a leak |
| `30.663ms` | How long the app was paused |

:::pitfall[`System.gc()` and flags copied from old blog posts]{level=mid}
- `System.gc()` triggers a Full GC (unless `-XX:+DisableExplicitGC`); calling it in production code is almost always wrong.
- CMS flags (`-XX:+UseConcMarkSweepGC`), `-XX:PermSize`, `-XX:+PrintGCDetails` are gone: newer JVMs fail or warn at startup. Modern GC logging uses `-Xlog:gc*`. `-XX:+ZGenerational` is also redundant since JDK 24.
- Setting `-Xmn`, `SurvivorRatio` or `NewRatio` for G1 usually hurts: G1 sizes young itself to meet `MaxGCPauseMillis`, and pinning it removes G1's main lever for keeping pauses short.
:::
::::

::::deep[Each OOM in detail, and handling OOMKilled]
| Message | Area | Usual causes | Direction |
| --- | --- | --- | --- |
| `Java heap space` | heap | leaks (unbounded caches, listeners, ThreadLocals); loading too much (unpaginated queries, `readAllBytes` on big files); heap too small | heap dump, fix the code; only grow the heap if the live set really is large |
| `GC overhead limit exceeded` | heap | GC took >98% of the time and reclaimed <2% of the heap. For years only Parallel GC threw this; G1 on JDK 21 throws `Java heap space` directly (re-run on 21.0.13). G1 gained the limit in JDK 26 (JDK-8212084), backported to the 25.0.3 update | same as above |
| `Metaspace` | metaspace | unbounded dynamic class generation (proxies, scripts), ClassLoader leaks on redeploy | `VM.classloader_stats`, find the retained loader |
| `Cannot reserve N bytes of direct buffer memory` | native memory | Netty, NIO, Kafka/gRPC clients holding direct buffers; limited to `-Xmx` by default | `-XX:MaxDirectMemorySize`, check buffers are returned to their pool |
| `unable to create native thread` | OS | too many threads (unbounded pools), `ulimit -u` or the container's `pids.max` | bound pools, virtual threads for blocking I/O, check limits |
| `Requested array size exceeds VM limit` | heap | allocating an array of close to `Integer.MAX_VALUE` elements | fix the size calculation |

`OutOfMemoryError` is the JVM reporting that an area it manages ran out; there's a stack trace and a heap dump. `OOMKilled` (exit code 137) is the kernel killing the process because **total RSS** exceeded the container's memory limit; no stack trace, no heap dump, the log just stops.

:::pitfall[A pod that was `OOMKilled` did not throw `OutOfMemoryError`]{level=senior}
`OOMKilled` (exit code 137) is the kernel killing the process because **total RSS** exceeded the memory limit: no stack trace, no heap dump. If the heap looks fine, heap + metaspace + thread stacks + direct buffers + code cache exceeded the limit.
:::

Fix: lower `MaxRAMPercentage` (75% is usually reasonable), cap direct memory and thread counts, and turn on Native Memory Tracking to see which area is large. Details and experiments in [virtual memory and the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm).
::::

::::deep[Experiment: produce three kinds of OOM and read the heap dump]
The program takes `heap`, `direct` or `meta` and triggers exactly that kind of `OutOfMemoryError` when run with small limits (`-Xmx64m`, `-XX:MaxDirectMemorySize=32m`, `-XX:MaxMetaspaceSize=24m`). For `heap`, enable the heap dump and find the object with the largest retained size.

```java
import java.nio.ByteBuffer;
import java.util.*;

public class Oom {
    static final Map<Integer, byte[]> CACHE = new HashMap<>();   // an unbounded "cache"

    public static void main(String[] args) throws Throwable {
        switch (args[0]) {
            case "heap" -> {
                for (int i = 0; ; i++) CACHE.put(i, new byte[1024 * 1024]);
            }
            case "direct" -> {
                List<ByteBuffer> keep = new ArrayList<>();
                while (true) keep.add(ByteBuffer.allocateDirect(1024 * 1024));
            }
            case "meta" -> {
                // load the same bytecode with a new loader each time: each is a new class
                byte[] b = Oom.class.getResourceAsStream("Oom$Holder.class").readAllBytes();
                List<Object> keep = new ArrayList<>();
                while (true) {
                    ClassLoader cl = new ClassLoader(null) {
                        { keep.add(defineClass("Oom$Holder", b, 0, b.length)); }
                    };
                    keep.add(cl);
                }
            }
            default -> throw new IllegalArgumentException(args[0]);
        }
    }

    static class Holder { int a; void m() {} }
}
```

Output on JDK 21 (`Overhead` is just an endless `map.put(i, "v" + i)` loop):

```text
$ java -Xmx64m -XX:+HeapDumpOnOutOfMemoryError Oom heap
java.lang.OutOfMemoryError: Java heap space
Dumping heap to java_pid4182.hprof ...
$ java -XX:MaxDirectMemorySize=32m Oom direct
java.lang.OutOfMemoryError: Cannot reserve 1048576 bytes of direct buffer memory (allocated: 33554432, limit: 33554432)
$ java -XX:MaxMetaspaceSize=24m Oom meta
java.lang.OutOfMemoryError: Metaspace
$ java -Xmx32m -XX:+UseParallelGC Overhead
java.lang.OutOfMemoryError: GC overhead limit exceeded
```

In the dump (about 35 MB), the Dominator Tree shows `Oom.CACHE` (a `HashMap`) retaining nearly the whole heap; the Path to GC Roots goes through the `Oom` class because `CACHE` is a `static` field. The `meta` case shows why holding a reference to a loader (or a class it loaded) means metaspace is never reclaimed.
::::

::::deep[Experiment: compare pauses of four collectors]
Run with `-Xms512m -Xmx512m` and each of `-XX:+UseSerialGC`, `ParallelGC`, `G1GC`, `ZGC`, three times each, with `-Xlog:gc`.

```java
public class Churn {
    public static void main(String[] args) {
        int window = 120_000;                       // 120k live 1 KB arrays
        byte[][] live = new byte[window][];
        long start = System.nanoTime(), maxGap = 0, last = start;
        for (long i = 0; i < 40_000_000L; i++) {
            byte[] garbage = new byte[64];           // very short-lived garbage
            garbage[0] = (byte) i;
            if (i % 8 == 0) live[(int) (i / 8 % window)] = new byte[1024];   // gradually replace live data
            if ((i & 0xFFFF) == 0) {                 // every ~65k iterations, measure the time gap
                long now = System.nanoTime();
                maxGap = Math.max(maxGap, now - last);
                last = now;
            }
        }
        System.out.printf("elapsed=%d ms, maxGap=%.1f ms%n",
            (System.nanoTime() - start) / 1_000_000, maxGap / 1e6);
    }
}
```

```bash
for gc in UseSerialGC UseParallelGC UseG1GC UseZGC; do
  for r in 1 2 3; do java -Xms512m -Xmx512m -XX:+$gc Churn; done
done
java -Xms512m -Xmx512m -XX:+UseZGC -Xlog:gc+phases Churn | grep Pause
```

A ZGC log sample (JDK 25) shows pauses in microseconds:

```text
[0.029s][info][gc,phases] GC(0) Y: Pause Mark Start (Major) 0.006ms
[0.031s][info][gc,phases] GC(0) Y: Pause Mark End 0.006ms
[0.031s][info][gc,phases] GC(0) Y: Pause Relocate Start 0.006ms
```

Why your numbers may differ:

- Core count: ZGC and G1 need idle cores for concurrent marking.
- JDK version: ZGC on JDK 21 isn't generational by default.
- The JIT may eliminate the `garbage` allocation through escape analysis (hence the write to `garbage[0]`).
- A timing loop is no substitute for JMH or a real load test.
::::

::::deep[Each leak-hunting step in detail, and the price of a heap dump]
1. **Confirm**: heap after each GC rises over hours under constant load (dashboard or GC log). High heap usage that drops back after GC is not a leak.
2. **Quick look without stopping the app**: `jcmd <pid> GC.class_histogram | head -20` twice, a few minutes apart; classes whose instance counts grow are suspects.
3. **Heap dump**: `jcmd <pid> GC.heap_dump /dumps/app.hprof` (pauses the app for seconds to tens of seconds depending on heap; with several replicas, take it from one removed from the load balancer). Or use the file left by `HeapDumpOnOutOfMemoryError`.
4. **Analyze**: MAT → Leak Suspects and Dominator Tree. **Shallow size** is the object alone; **retained size** is what would be freed if it went away, which is what matters. Pick the biggest object → Path to GC Roots (excluding weak/soft refs) to see the chain holding it, for example `static CACHE → HashMap → 2 million entries`.
5. **Fix and prove it**: bound the cache (Caffeine with `maximumSize`, TTL), remove listeners, `remove()` ThreadLocals in `finally`; run a soak test for a few hours and check old-after-GC stays flat.

:::tradeoff[Heap dumps in production: valuable data at a price]{level=senior}
- **Gain**: hard evidence of who holds memory, which logs and metrics can't give you.
- **Cost**: the JVM pauses while writing (an 8 GB heap can take tens of seconds), the file is as big as the used heap, and it **contains real data**: tokens, passwords, personal information. Treat dumps as sensitive data (encrypt, delete when done, never paste in chat).
- Lighter alternatives: `GC.class_histogram` (seconds), Java Flight Recorder always on at ~1% overhead (`jcmd <pid> JFR.start`), whose Old Object Sample events help with leaks.
:::
::::

## 5. Working with AI

**Key idea:** AI reads GC logs quickly but often proposes JVM flags copied from old blog posts; check every flag against your JDK version and the pod's memory limit.

**Hand to AI:** summarise a GC log into a pause table per hour, compare two `GC.class_histogram` runs, write a soak test, translate old flags to `-Xlog`.

**Check yourself in AI-written code:**

- [ ] No removed or redundant flags: `UseConcMarkSweepGC`, `PermSize`, `PrintGCDetails`, `ZGenerational`.
- [ ] Heap plus off-heap memory stays below the pod limit; use `MaxRAMPercentage` (~75%).
- [ ] No `-Xmn` or `NewRatio` with G1.
- [ ] `HeapDumpOnOutOfMemoryError` with `HeapDumpPath` on a writable volume, plus `ExitOnOutOfMemoryError`.
- [ ] A collector change comes with before/after numbers (p99, CPU, throughput).
- [ ] Leak fixes have a size bound or TTL; `ThreadLocal.remove()` sits in `finally`.

**Sample prompt:**

```text
Here is a 6-hour GC log from a Spring Boot service (JDK 25, G1, pod limit 2 GiB) and two GC.class_histogram runs 10 minutes apart.
1. Build an hourly table: p99 pause, max pause, heap after GC for mixed/full collections.
2. Does heap after GC grow steadily? If so, which class in the histogram grows with it.
3. List leak hypotheses ranked by evidence; point out which numbers rule each one out.
Don't propose new JVM flags until I agree with the diagnosis.
```

## 6. Exercises for the AI era

**Key idea:** practise judgment: review AI-written config, choose a collector, read a memory incident.

### Exercise 1: Review a JVM config proposed by AI

Pod limit 2 GiB, JDK 25. AI wrote the flags below, described as "tuned for a 2 GiB container, low pauses, heap dump included". Find the mistakes and fix them.

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC -Xmn512m -XX:MaxGCPauseMillis=50 \
     -XX:+ZGenerational -XX:+PrintGCDetails \
     -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
```

::::deep[Solution to Exercise 1]
- `-Xmx2g` equals the limit: heap plus metaspace, thread stacks, direct buffers and code cache exceed 2 GiB, and the pod is `OOMKilled` with no heap dump. Use `-XX:MaxRAMPercentage=75`.
- `-Xmn512m` with G1 disables young resizing, so `MaxGCPauseMillis=50` can't be met; drop `-Xmn` and set the pause target from the real SLO (the 200 ms default is usually enough).
- `-XX:+ZGenerational` is redundant (this is G1, and the flag is obsolete since JDK 24); `-XX:+PrintGCDetails` is gone, use `-Xlog:gc*:file=...`.
- No `HeapDumpPath` on a writable volume: the dump goes to the working directory, usually the container's ephemeral filesystem, and disappears on restart. `-XX:+ExitOnOutOfMemoryError` is missing.
- Prove it: load test with a 2 GiB limit, compare RSS (`kubectl top pod`) against the limit and p99 pauses in the GC log before and after.
::::

### Exercise 2: G1 or ZGC

Payment gateway: 24 GB heap, p99 SLO < 50 ms, CPU at 45% on 8 cores; G1 mixed pauses of 60–90 ms line up with the p99 spikes. AI offers two options: (A) keep G1 and lower `MaxGCPauseMillis` to 30; (B) switch to ZGC. Choose, explain, and say what would change your choice.

::::deep[Solution to Exercise 2]
- Choose **ZGC**: G1 pauses grow with the live data in the chosen regions; lowering the target only makes G1 collect less each time, so GCs get more frequent, throughput drops, and with 24 GB of live data staying under 30 ms is still hard. ZGC keeps pauses under 1 ms almost regardless of heap size, and ~55% CPU is free for concurrent GC.
- Prove it with a load test: compare p99, CPU, throughput and `Allocation Stall` in the ZGC log.
- The choice changes when CPU is already at 85–90% (ZGC competes with the app), the machine has few cores, or the goal is batch throughput (then Parallel). If the pauses come from a leak or premature promotion, fix the code before switching collectors.
::::

### Exercise 3: Read an incident

After deploying a build with an "in-memory exchange-rate cache": old after GC grows from 500 MB to 1.6 GB in 5 hours under steady load; the G1 log shows `Pause Full` every 3 minutes; `java.util.HashMap$Node` in the histogram grows from 1.2 to 1.9 million in 10 minutes. Diagnose, say what you do in the next 15 minutes, and how you fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnosis: a **memory leak** (heap after GC grows steadily under steady load, Full GCs get more frequent); the suspect is the new cache's unbounded map.
- Next 15 minutes: take a heap dump from an instance removed from the load balancer (`jcmd <pid> GC.heap_dump`), then roll back or restart to save traffic. Don't raise `-Xmx`: it only delays the crash.
- Root cause: MAT → Dominator Tree by retained size → Path to GC Roots to confirm the cache's `static` map holds the entries. Replace it with Caffeine with `maximumSize` and a TTL, add a soak test of a few hours to check old after GC stays flat, and alert when old after GC passes 70% of the heap.
::::

## Remember

- [ ] Garbage has no path from a GC root; a leak is a reference you no longer need.
- [ ] G1 by default; ZGC when pauses show in p99 and CPU is spare; choose with a load test.
- [ ] Heap **after GC** rising for hours is the leak signal.
- [ ] Read the text after the OOM colon; `OOMKilled` is the kernel, not the JVM.
- [ ] Read heap dumps in MAT by retained size.
- [ ] Review AI-proposed JVM flags against the JDK version, the memory limit and before/after numbers.

## References

- OpenJDK: [JEP 490](https://openjdk.org/jeps/490), [JEP 519](https://openjdk.org/jeps/519), [JEP 521](https://openjdk.org/jeps/521), [JEP 522](https://openjdk.org/jeps/522), [JEP 523](https://openjdk.org/jeps/523), [JEP 534](https://openjdk.org/jeps/534)
- [JDK-8212084: G1 implement UseGCOverheadLimit](https://bugs.openjdk.org/browse/JDK-8212084); backport to 25.0.3: [commit d3a008f](https://github.com/openjdk/jdk25u/commit/d3a008f108feaa6950b9972e5c8162e8ca47fd7c)
- [JDK 27 (OpenJDK)](https://openjdk.org/projects/jdk/27/): GA on 15 September 2026, includes JEP 523 and JEP 534

## Useful phrases for interviews

- "Java uses **reachability from GC roots**, so cycles are collected; a leak is a **reference we forgot to drop**."
- "Young collections are cheap because their cost scales with the **live set**, not the garbage."
- "G1 is my **default**; I'd move to **ZGC** if GC pauses show up in our p99 and we have CPU headroom."
- "The number I watch is **old generation after GC**; if it keeps climbing, I suspect a leak."
- "The text after the colon in an OutOfMemoryError tells me **which memory area** ran out."
- "**OOMKilled is the kernel**, not the JVM; that's total RSS, not the heap."
- "I always run with **HeapDumpOnOutOfMemoryError and ExitOnOutOfMemoryError** in production."
- "In MAT I sort the dominator tree by **retained size** and follow the **path to GC roots**."

