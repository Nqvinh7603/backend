---
title: "Garbage collection in the JVM: G1, ZGC, reading GC logs and diagnosing OutOfMemoryError"
description: "How the GC decides what is garbage, the generational heap (Eden, Survivor, Old), how Serial, Parallel, G1, ZGC and Shenandoah differ with measurements on JDK 25, how to read GC logs, the six kinds of OutOfMemoryError and a process for finding memory leaks in production."
date: 2026-11-19
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [garbage-collection, g1, zgc, outofmemoryerror, heap-dump]
---

"How do G1 and ZGC differ, and when do you use which" and "the heap has free space but the app still throws OOM, why" are the two JVM questions seniors get most. This post explains GC from the ground up (what counts as garbage), compares collectors with real numbers, then walks through each kind of `OutOfMemoryError` and how to find the cause in production. Read [the JVM's memory areas](/en/posts/jvm-vung-nho-va-classloader) first.

:::summary
- Garbage is any object with no path from a GC root (locals of running threads, `static` fields, live threads, JNI). Reference cycles don't keep anything alive.
- The heap is generational because most objects die young: Eden → Survivor → Old. Minor GCs clean the young generation cheaply; cleaning old is expensive.
- G1 (default since JDK 9) splits the heap into regions and targets ~200 ms pauses. ZGC does almost everything concurrently with the app, with sub-millisecond pauses, at the cost of more CPU.
- Pick by goal: throughput (batch) → Parallel; balance (most services) → G1; steady latency with a large heap → ZGC.
- The six kinds of OOM point at six different places: heap, GC overhead, Metaspace, direct buffers, native threads, oversized arrays. A pod that is `OOMKilled` did not hit a Java OOM.
- Trap #1: raising `-Xmx` to "fix" a leak only makes the app die later. Always enable `-XX:+HeapDumpOnOutOfMemoryError` and read the dump.

**Picture it:** the GC is a cleaner following ropes tied to the front door (GC roots). Anything still tied to a rope stays, anything untied goes, even two items tied only to each other. Serial sends everyone outside before cleaning; ZGC cleans while people keep walking around and only asks them to freeze for an instant.
:::

**At a glance:**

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

## 1. What is garbage: reachability and GC roots

**Key idea:** the JVM doesn't count references; it starts from the GC roots, follows every reference and marks whatever it reaches. Unmarked objects are garbage, even if they point at each other.

GC roots include:

- Locals and parameters in the frames of every running thread.
- `static` fields of loaded classes (through the `Class` object and its ClassLoader).
- Live threads and held monitors (`synchronized`).
- References from native code (JNI global refs).

Consequence: a Java "memory leak" isn't a forgotten `free`, it's **a reference you no longer need but still hold**. Usual sources: an unbounded `static Map` used as a cache, listeners registered and never removed, a `ThreadLocal` not `remove()`d on a pool thread, a collection in a singleton that only ever grows.

::::deep[When to use soft, weak and phantom references]
:::til[Four kinds of references: strong, soft, weak, phantom]{level=mid}
- **Strong** (the normal kind): held means kept.
- **Soft** (`SoftReference`): cleared only when the heap is nearly exhausted. Once used for caches, now rarely recommended because it's unpredictable; a size-bounded cache (Caffeine) is better.
- **Weak** (`WeakReference`, `WeakHashMap`): cleared at the next GC if only weak refs remain. Use it to attach side data to an object without extending its life. Trap: `WeakHashMap` is weak in its **keys**; a value that points back to its key is never cleared.
- **Phantom** (`PhantomReference`, the basis of `Cleaner`): only signals "the object is dead" so native resources can be released. Replaces `finalize()` (deprecated for removal since JDK 18).
:::
::::

## 2. The generational heap

**Key idea:** most objects die very young (gone when the request ends), a few live very long (caches, beans). So the heap is split into young (Eden + 2 Survivors) and old: young collections run often and cheaply, because their cost is proportional to the **live** objects, not the garbage.

- **Allocation**: each thread has a TLAB (thread-local allocation buffer, its own slice of Eden), so `new` is just a pointer bump, no lock.
- **Minor GC**: when Eden fills, the app pauses briefly, live objects are copied into the empty Survivor and age by one; Eden and the old Survivor become completely empty (no fragmentation).
- **Promotion**: an object that survives enough collections (up to `MaxTenuringThreshold`, default 15) or doesn't fit in Survivor moves to Old.
- **Old fills up**: G1 runs mixed GCs (young plus part of old); if it can't keep up, a Full GC stops everything, the slowest case.

:::pitfall[Premature promotion: medium-lived objects fill the old generation]{level=senior}
"Medium-lived" objects (a session of a few minutes, a batch in progress, the buffer of a slow request) survive a few minor GCs, get promoted to old, die there, and are only reclaimed by expensive collections. Sign in the GC log: old grows steadily under a constant load, mixed/full GCs get more frequent.

The right approach: fix the code first (bound caches, don't hold large buffers across requests, paginate instead of loading everything), and only resize the young generation when the log proves it. With G1, don't pin `-Xmn`, because it disables G1's resizing of young to meet the pause target.
:::

## 3. The collectors: Serial, Parallel, G1, ZGC, Shenandoah

**Key idea:** every collector marks live objects and then frees garbage by sweeping, compacting or copying. They differ in whether that work happens while the app is stopped (stop-the-world, STW) or concurrently with it.

| Collector | Idea | Pause | Good for |
| --- | --- | --- | --- |
| Serial (`-XX:+UseSerialGC`) | one GC thread, stops everything | long on large heaps | 1-CPU containers, heaps of a few hundred MB, tools, CLIs |
| Parallel (`-XX:+UseParallelGC`) | many GC threads, still stops everything | medium, grows with the heap | batch, ETL: maximum throughput, pauses tolerated |
| G1 (`-XX:+UseG1GC`, default) | regions; concurrent marking of old; copies the most-garbage regions first | target `MaxGCPauseMillis=200` | most web services, heaps of a few GB to tens of GB |
| ZGC (`-XX:+UseZGC`) | marks, copies and relocates concurrently using load barriers and colored pointers | under 1 ms, nearly independent of heap size | latency-sensitive APIs, large heaps (up to 16 TB) |
| Shenandoah (`-XX:+UseShenandoahGC`) | concurrent relocation (Red Hat), in many OpenJDK builds, not in Oracle JDK | very short | same niche as ZGC |

CMS (Concurrent Mark Sweep) was deprecated in JDK 9 and removed in JDK 14. The JVM picks Serial instead of G1 when the machine (or container) has fewer than 2 CPUs or less than about 1.8 GB of RAM; check with `java -XX:+PrintFlagsFinal -version | grep Use.*GC`.

Experiment: a program keeps about 120 MB of live data (a sliding window) and keeps creating garbage, fixed 512 MB heap, JDK 25, 10-core machine, three runs per collector. `maxGap` is the longest stall the application thread observed.

| Collector | Run time | maxGap | Longest pause in the GC log |
| --- | --- | --- | --- |
| Serial | 708–827 ms | 19–48 ms | 35 ms |
| Parallel | 803–890 ms | 20–22 ms | 19 ms |
| G1 | 797–1278 ms | 33 ms | 33 ms |
| ZGC (generational) | 367–389 ms | 4.8 ms | 0.006 ms |

Read the numbers carefully: this is a small synthetic load on a machine with idle cores, so ZGC is fastest here because it uses the spare cores to collect concurrently; on a machine with few cores or busy CPUs, ZGC competes with the app and throughput is usually a few percent below G1/Parallel. ZGC's pauses are measured in microseconds, yet the app still saw ~5 ms gaps from thread scheduling and allocations waiting on GC. The lesson to remember is the **shape**: Serial/Parallel/G1 pauses grow with the live data, ZGC's don't.

::::deep[ZGC across versions and why it doesn't need to stop to move objects]
- JDK 11: experimental ZGC. JDK 15: production-ready. JDK 21: generational mode added (`-XX:+ZGenerational`). JDK 23: generational is the default. JDK 24: the non-generational mode is gone. Material saying "ZGC pauses < 10 ms, Java 11+" describes the first version; today's pauses are usually below 1 ms.
- **Colored pointers**: a few bits of every 64-bit reference record its state (marked, relocated or not).
- **Load barrier**: whenever the app loads a reference from the heap, a small piece of code checks its color; if the object has moved, the barrier fixes the reference on the spot. That's how the GC relocates objects while the app runs.
- The cost: the barrier spends a few percent of CPU on every reference load, and concurrent GC threads take extra cores. If allocation outruns reclamation, allocating threads are blocked (an allocation stall, logged as `Allocation Stall`); the fix is more heap or less allocation.
- G1 uses a write barrier (recording old-to-young references in remembered sets) and still stops the app while copying regions; that's why G1 pauses grow with the live data in the chosen regions.
::::

:::tradeoff[G1 or ZGC for a Spring Boot service]{level=senior}
- **G1** is the sensible default: good throughput, little extra CPU, and pauses of tens to a hundred ms are fine for most APIs with a p99 SLO of a few hundred ms. Rarely needs tuning beyond heap size.
- **ZGC** is worth switching to when GC pauses clearly show in p99/p999 (the GC log lines up with latency spikes), the heap is large (tens of GB) or the SLO is tight (payments, trading, gateways). Budget 10–20% spare CPU and heap headroom so the GC keeps up.
- **Parallel** for batch jobs that only care about total run time.
- Decide with numbers: load test each GC (see [performance testing](/en/posts/performance-test-load-stress-soak)), compare p99 latency, CPU and throughput; don't switch because "someone said it's faster".
:::

## 4. Tuning GC: few flags, real measurements

**Key idea:** the most important setting is heap size; then the collector and (for G1) the pause target. Every other change needs a GC log to justify it.

```bash
java -Xms2g -Xmx2g \                       # fixed heap: no time spent resizing
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \         # die cleanly so the orchestrator restarts it
     -jar app.jar
```

In a container, use `-XX:MaxRAMPercentage` instead of a hard `-Xmx` (see [the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm)). Reading one G1 log line:

```text
[0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

- `Pause Young (Normal)`: a minor GC; `Pause Young (Mixed)` also cleaned old regions; `Pause Full` stopped everything and is worth worrying about.
- `219M->147M(512M)`: heap used before → after (committed heap). The **after** number of mixed/full GCs is your live data; if it keeps rising over hours, suspect a leak.
- `30.663ms`: how long the app was paused.

Four metrics worth a dashboard (Micrometer ships `jvm.gc.pause`, `jvm.memory.used`): p99 and max pause, % of CPU time spent in GC, allocation rate (MB/s), old generation after GC.

::::deep[GC flags and habits to drop]
:::pitfall[`System.gc()` and flags copied from old blog posts]{level=mid}
- `System.gc()` triggers a Full GC (unless `-XX:+DisableExplicitGC`); calling it in production code is almost always wrong.
- CMS flags (`-XX:+UseConcMarkSweepGC`), `-XX:PermSize`, `-XX:+PrintGCDetails` are gone: newer JVMs fail or warn at startup. Modern GC logging uses `-Xlog:gc*`.
- Setting `-Xmn`, `SurvivorRatio` or `NewRatio` for G1 usually hurts: G1 sizes young itself to meet `MaxGCPauseMillis`, and pinning it removes G1's main lever for keeping pauses short.
:::
::::

## 5. The six kinds of OutOfMemoryError

**Key idea:** the text after the colon tells you which area ran out. Read it before doing anything else.

| Message | Area | Usual causes | Direction |
| --- | --- | --- | --- |
| `Java heap space` | heap | leaks (unbounded caches, listeners, ThreadLocals); loading too much (unpaginated queries, `readAllBytes` on big files); heap too small | heap dump, fix the code; only grow the heap if the live set really is large |
| `GC overhead limit exceeded` | heap | GC took >98% of the time and reclaimed <2% of the heap. Only Parallel GC throws this; G1 on JDK 21 and 25 throws `Java heap space` directly | same as above |
| `Metaspace` | metaspace | unbounded dynamic class generation (proxies, scripts), ClassLoader leaks on redeploy | `VM.classloader_stats`, find the retained loader |
| `Cannot reserve N bytes of direct buffer memory` | native memory | Netty, NIO, Kafka/gRPC clients holding direct buffers; limited to `-Xmx` by default | `-XX:MaxDirectMemorySize`, check buffers are returned to their pool |
| `unable to create native thread` | OS | too many threads (unbounded pools), `ulimit -u` or the container's `pids.max` | bound pools, virtual threads for blocking I/O, check limits |
| `Requested array size exceeds VM limit` | heap | allocating an array of close to `Integer.MAX_VALUE` elements | fix the size calculation |

Four kinds reproduced on JDK 21 (`Oom` is in Exercise 1; `Overhead` is just an endless `map.put(i, "v" + i)` loop):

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

:::pitfall[A pod that was `OOMKilled` did not throw `OutOfMemoryError`]{level=senior}
`OutOfMemoryError` is the JVM reporting that an area it manages ran out; there's a stack trace and a heap dump. `OOMKilled` (exit code 137) is the kernel killing the process because **total RSS** exceeded the container's memory limit; no stack trace, no heap dump, the log just stops.

`OOMKilled` while the heap looks fine means heap + metaspace + thread stacks + direct buffers + code cache exceeded the limit. Fix: lower `MaxRAMPercentage` (75% is usually reasonable), cap direct memory and thread counts, and turn on Native Memory Tracking to see which area is large. Details and experiments in [virtual memory and the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm).
:::

## 6. Finding a memory leak in production

**Key idea:** confirm with numbers (old-after-GC keeps climbing), take a heap dump, open it in Eclipse MAT, look at the dominator tree by retained size, then follow the path to GC roots to see who is holding on.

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

## Exercises

### Exercise 1: produce three kinds of OOM and read them

**Task:** write a program that takes `heap`, `direct` or `meta` and triggers exactly that kind of `OutOfMemoryError`, running with small limits (`-Xmx64m`, `-XX:MaxDirectMemorySize=32m`, `-XX:MaxMetaspaceSize=24m`). For `heap`, enable the heap dump and say which object has the largest retained size in it.

::::deep[Solution to Exercise 1]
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

Output (JDK 21):

```text
$ java -Xmx64m -XX:+HeapDumpOnOutOfMemoryError Oom heap
java.lang.OutOfMemoryError: Java heap space
Dumping heap to java_pid4182.hprof ...
$ java -XX:MaxDirectMemorySize=32m Oom direct
java.lang.OutOfMemoryError: Cannot reserve 1048576 bytes of direct buffer memory (allocated: 33554432, limit: 33554432)
$ java -XX:MaxMetaspaceSize=24m Oom meta
java.lang.OutOfMemoryError: Metaspace
```

In the dump (about 35 MB), the Dominator Tree shows `Oom.CACHE` (a `HashMap`) retaining nearly the whole heap; the Path to GC Roots goes through the `Oom` class because `CACHE` is a `static` field. The `meta` case shows why holding a reference to a loader (or a class it loaded) means metaspace is never reclaimed.
::::

### Exercise 2: compare pauses of four collectors

**Task:** write a program that keeps about 120 MB of live data and keeps creating garbage; measure the longest stall the application thread sees. Run it with `-Xms512m -Xmx512m` and each of `-XX:+UseSerialGC`, `ParallelGC`, `G1GC`, `ZGC`, three times each, with `-Xlog:gc`. Explain why your results may differ from the table in section 3.

::::deep[Solution to Exercise 2]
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

Why numbers vary: core count (ZGC and G1 need idle cores for concurrent marking), JDK version (ZGC on JDK 21 isn't generational by default), the JIT may eliminate the `garbage` allocation through escape analysis (hence the write to `garbage[0]`), and a timing loop is no substitute for JMH or a real load test. The takeaway: pauses of stop-and-copy collectors grow with live data, ZGC's barely do; throughput must be measured on the real workload.
::::

## Remember

- Explain what a GC root is and why reference cycles don't leak in Java.
- Describe an object's path through Eden, Survivor, Old, and what premature promotion is.
- Compare Serial, Parallel, G1 and ZGC on pauses, throughput and CPU, and choose with measurements.
- Read a GC log line and recognize a leak (heap after GC keeps rising).
- List the six kinds of `OutOfMemoryError`, tell them apart from `OOMKilled`, and walk through heap dump → MAT.

## Interview questions

:::interview[How does the GC decide which objects are garbage? Does Java use reference counting?]{level=mid}
**No; the GC starts from GC roots (locals of running threads, static fields, live threads, JNI refs), follows every reference, and anything it can't reach is garbage.**

Because it's based on reachability, two objects pointing at each other with nothing from a root pointing at them are still collected, unlike reference counting (Python's primary scheme, which needs a separate cycle detector). A Java memory leak is therefore "there's still a path to an object you no longer need": static maps, listeners never removed, ThreadLocals on pool threads.
:::

:::interview[Why is the heap split into young and old? How do minor, major and full GCs differ?]{level=mid}
**Because most objects die young; collecting young alone is cheap because the cost is proportional to the live objects, so it can run often at little cost.**

- Minor (young) GC: cleans Eden and Survivor, copying live objects to Survivor or promoting them to Old. Usually a few ms to tens of ms.
- Major/mixed: cleans old (G1's mixed GC cleans young plus the old regions with the most garbage).
- Full GC: cleans the whole heap in one pause; with G1 it's a sign the GC can't keep up (promotion too fast, humongous objects, heap too small).
:::

:::interview[How do G1 and ZGC differ? When would you choose ZGC?]{level=senior}
**G1 splits the heap into regions and copies objects while the app is paused, targeting ~200 ms pauses; ZGC relocates objects concurrently using load barriers, with sub-millisecond pauses nearly independent of heap size, at the cost of more CPU.**

G1 is a good default for most services: high throughput, little extra CPU. Choose ZGC when GC pauses clearly show in p99 (GC log matching latency spikes), the heap is tens of GB, or the latency SLO is tight, and there's 10–20% spare CPU. Decide with a load test comparing p99, CPU and throughput. Mind versions: generational ZGC since JDK 21, the only mode since JDK 24.
:::

:::interview[What is a humongous object in G1 and why does it cause trouble?]{level=senior}
**An object at least half a region in size is allocated directly into its own contiguous regions (humongous regions), skipping Eden.**

Trouble: it occupies whole regions even if it uses only part (fragmentation), it needs contiguous regions so it can trigger a GC or Full GC while the heap has free but scattered space, and each humongous allocation can kick off a marking cycle. If the log shows many `Humongous Allocation`s: shrink large arrays/buffers (stream instead of reading a whole file into a `byte[]`, split batches), or raise `-XX:G1HeapRegionSize` (1–512 MB since JDK 18).
:::

:::interview[The heap has free space but the app still throws OutOfMemoryError. What could it be?]{level=senior}
**An OOM that isn't about the heap: `Metaspace`, `Cannot reserve ... direct buffer memory`, `unable to create native thread`, or `Requested array size exceeds VM limit`; and if the pod was killed with exit 137, it's the kernel's `OOMKilled`, not a Java OOM.**

Read the text after the colon. Metaspace: generated classes or a loader leak. Direct buffers: Netty/NIO, set `MaxDirectMemorySize`. Native threads: unbounded pools, `ulimit`/`pids.max`. `OOMKilled`: total RSS (heap + metaspace + stacks + direct + code cache) exceeded the limit; lower `MaxRAMPercentage` and measure with NMT.
:::

:::interview[You suspect a memory leak in production. What do you do, in order?]{level=senior}
**Confirm with numbers (heap after GC rising steadily for hours), compare `GC.class_histogram` at two points in time, take a heap dump from an instance removed from traffic, analyze the dominator tree and path to GC roots in MAT, fix it, then prove it with a soak test.**

While waiting for the fix you can limit damage with periodic restarts or a bigger heap, but say clearly that's a band-aid. Common sources: unbounded caches, ThreadLocals never removed, listeners never deregistered, collections in singleton beans that only grow, unpaginated query results. Mention security: heap dumps contain real data.
:::

:::interview[Should `-Xms` equal `-Xmx`? What do you tune in GC?]{level=mid}
**For long-running services, setting them equal is reasonable: no heap resizing and a predictable footprint; in containers use `MaxRAMPercentage`/`InitialRAMPercentage` relative to the limit.**

Beyond heap size you usually only need: the collector, (G1) `MaxGCPauseMillis` if you have a clear target, rotating GC logs, `HeapDumpOnOutOfMemoryError`, `ExitOnOutOfMemoryError`. Don't set `-Xmn`/`NewRatio` for G1 and don't copy CMS flags. Any other change should come with GC logs from before and after.
:::

:::interview[What does `GC overhead limit exceeded` mean?]{level=mid}
**The JVM spent more than 98% of its time in GC while reclaiming less than 2% of the heap each time, so it gave up instead of letting the app crawl along.**

It's essentially `Java heap space`: the live data is nearly the size of the heap (a leak or a heap that's too small). Only Parallel GC throws it; with G1 (the default) you see `Java heap space` directly. Handle it like a heap OOM: heap dump, find who holds the memory.
:::

:::interview[How do strong, soft, weak and phantom references differ? When do you use `WeakHashMap`, and what's the trap?]{level=senior}
**They differ in when the GC may reclaim the object: strong never (while reachable), soft when the heap is nearly full, weak at the next GC, and phantom only tells you the object is already dead.**

- Soft: once used for memory-sensitive caches, but under pressure the GC clears them in bulk and the cache goes cold all at once; a size-bounded cache (Caffeine) is more predictable.
- Weak: attach extra data to an object without keeping it alive, e.g. metadata per `Class`/`ClassLoader`, listeners.
- Phantom: `get()` always returns `null`; use it with a `ReferenceQueue` or `Cleaner` to free native resources.
- `WeakHashMap` is weak on the **key**, not the value. Trap 1: a value that points back to its key keeps the key reachable, so the entry never goes away. Trap 2: keys that are `String` literals or small (cached) `Integer`s are always reachable too. It isn't thread-safe either.
:::

:::interview[A Java service in production is at 100% CPU, or hung and not responding. How do you investigate?]{level=senior}
**Split the two cases first: high CPU means some thread is running (a loop, GC, a regex); hung with low CPU means threads are waiting (a lock, deadlock, an exhausted pool, I/O with no timeout). Then take several thread dumps a few seconds apart.**

1. High CPU: `top -H -p <pid>` to find the hot thread, convert its tid to hex (`printf '%x' <tid>`), find `nid=0x...` in `jcmd <pid> Thread.print`. If it's a GC thread, read the GC log; usually the heap is nearly full.
2. Hung: three dumps 5–10 seconds apart; a thread stuck on the same `BLOCKED`/`WAITING` frame in all three is the culprit. The dump reports deadlocks itself; an exhausted pool shows up as every worker waiting on the connection pool or the same HTTP call. With virtual threads, use `jcmd <pid> Thread.dump_to_file -format=json`.
3. Still unclear: record a profile with JFR (`jcmd <pid> JFR.start duration=60s filename=x.jfr`, low overhead, open in JMC) or async-profiler for CPU, lock and allocation flame graphs.
4. In a container, check cgroup CPU throttling before concluding the code is slow.
:::

## Useful phrases for interviews

- "Java uses **reachability from GC roots**, so cycles are collected; a leak is a **reference we forgot to drop**."
- "Young collections are cheap because their cost scales with the **live set**, not the garbage."
- "G1 is my **default**; I'd move to **ZGC** if GC pauses show up in our p99 and we have CPU headroom."
- "The number I watch is **old generation after GC**; if it keeps climbing, I suspect a leak."
- "The text after the colon in an OutOfMemoryError tells me **which memory area** ran out."
- "**OOMKilled is the kernel**, not the JVM; that's total RSS, not the heap."
- "I always run with **HeapDumpOnOutOfMemoryError and ExitOnOutOfMemoryError** in production."
- "In MAT I sort the dominator tree by **retained size** and follow the **path to GC roots**."

---

Self-compiled notes from official documentation and hands-on practice.
