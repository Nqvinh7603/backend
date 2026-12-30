---
title: "Garbage collection in the JVM: G1, ZGC, reading GC logs and diagnosing OutOfMemoryError"
description: "The heap goes from 2 GB to 4 GB and the pod still dies, only 8 hours later. How to read a GC log to tell whether there is a leak, find the code that is holding the data, and know when moving from G1 to ZGC is worth it."
date: 2026-11-19
area: java-core
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [garbage-collection, g1, zgc, outofmemoryerror, heap-dump]
---

:::summary
A garbage collector only removes objects that nothing points to, so an unbounded cache keeps growing no matter how much heap you give it. Watch the heap level right after each collection: if it climbs for hours, it is almost certainly a leak. Take a heap dump to see who is holding the data before you think about changing collectors.
:::

::::sheet
### GC roots and collected objects
The JVM starts from the **GC roots** and follows every reference. Any object it can't reach is collected. Common GC roots:

- Local variables and parameters of running threads
- `static` fields of loaded classes
- Live threads and held monitors
- References from native code (JNI)

### Young generation and old generation
Most objects are used only briefly, so the heap is split into young and old. Cleaning young is fast because few objects there are still live.

| Area | What happens |
| --- | --- |
| Eden | `new` allocates fast through a TLAB |
| Survivor | Minor GC copies live objects, age +1 |
| Old | Objects past the age limit (max 15) |
| Old passes a threshold (G1) | Concurrent mark, then mixed GC; if too slow, Full GC |

### Comparing Parallel, G1 and ZGC
Collectors differ in how much work they do with the app stopped (**stop-the-world**) and how much while it runs. Confirm your choice with a load test.

| Collector | Pause | Fits |
| --- | --- | --- |
| Parallel | Grows with live data | Batch, throughput first |
| G1 (default) | Targets ~200 ms | Most web services |
| ZGC | Under 1 ms | Large heaps, tight SLOs |

### Setting the heap size and turning on the GC log
Set the heap size first, then choose the collector and the pause target. In the GC log, a heap level after collection that climbs for hours is a sign of a leak.

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC \
  -XX:MaxGCPauseMillis=200 \
  -Xlog:gc*:file=/var/log/app/gc.log \
  -XX:+HeapDumpOnOutOfMemoryError \
  -XX:+ExitOnOutOfMemoryError -jar app.jar
```

### Types of `OutOfMemoryError` and `OOMKilled`
The message of an `OutOfMemoryError` tells you which memory area ran out. `OOMKilled` (exit 137) means the kernel stopped a process that went over the pod's memory limit.

- `Java heap space` comes from a leak or too much data
- `Metaspace` comes from too many classes, often after redeploys
- `direct buffer memory` comes from Netty or NIO buffers
- `unable to create native thread` comes from too many threads

### Finding a memory leak with a heap dump
When the heap after collection keeps growing, open a **heap dump** in Eclipse MAT. Find the object with the largest **retained size**, then see which GC root holds it.

```mermaid
flowchart TD
  A["Old after GC keeps growing"] --> B["GC.class_histogram twice"]
  B --> C["jcmd GC.heap_dump"]
  C --> D["MAT: Dominator Tree"]
  D --> E["Path to GC Roots"]
  E --> F["Fix code, soak test"]
```

### Remember
- A Java memory leak is a reference to data you no longer use.
- ZGC pauses for under 1 ms but uses more CPU than G1.
- Pauses in Serial, Parallel and G1 grow with live data.
- Always enable `-XX:+HeapDumpOnOutOfMemoryError`.
### Interview points
- How does the GC know what to collect? → It collects whatever it can't reach from the GC roots.
- How do G1 and ZGC differ? → G1 stops the app to copy objects, ZGC copies them while the app runs.
- Why an OOM with free heap? → Metaspace, direct buffers or native threads may have run out.
### Common mistakes
- Raising `-Xmx` when there is a leak only makes the app die later.
- Fixing `-Xmn` makes it hard for G1 to meet its pause target.
- Confusing a container's `OOMKilled` with the JVM's `OutOfMemoryError`.
::::

An ordering API has a p99 of 120 ms, but about every 40 minutes it jumps to 900 ms. After 6 hours the pod dies with `OutOfMemoryError: Java heap space`. The team raises `-Xmx` from 2g to 4g and the pod still dies, this time after 14 hours. The heap level right after each collection had gone from 600 MB to 1.7 GB over those 6 hours, while the request rate stayed flat.

## GC roots and memory leaks in Java

**A memory leak in Java is data that is no longer used but still has a reference, so the garbage collector can't remove it.**

The JVM starts from the GC roots (local variables of running threads, `static` fields, the threads themselves) and follows every reference. Anything it can't reach is removed. In a `static Map` cache that only ever grows, every entry can still be reached.

- The young generation holds new objects and is cleaned often and quickly.
- The old generation holds objects that survive several collections, and cleaning it costs much more. Leaked data piles up here.

While cleaning, the collector stops the app (stop-the-world) to trace and copy live objects. The more data piles up, the longer each stop, which is why p99 jumps to 900 ms.

## Reading the GC log to spot a memory leak

**Follow the heap level right after each collection: if it climbs every hour under the same load, go looking for a leak.**

Turn the log on with `-Xlog:gc*` and each collection writes a line like this:

```text
[0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

The heap had 219 MB before and 147 MB after, its current size is 512 MB, and the app stopped for 30.6 ms. A heap that fills up and drops back to the same level is normal. `Pause Full` lines every few minutes mean the heap is nearly used up.

## Finding a memory leak with a heap dump and Eclipse MAT

**A heap dump shows which object takes the most memory and which GC root is holding it.**

1. Run `jcmd <pid> GC.class_histogram | head -20` twice, a few minutes apart. A class whose object count keeps rising needs a closer look.
2. Take one instance out of the load balancer and run `jcmd <pid> GC.heap_dump /dumps/app.hprof`. The app freezes for anything from a few seconds to a few tens of seconds.
3. Open the file in Eclipse MAT, go to Dominator Tree and sort by retained size, which is how much memory would come back if that object disappeared.
4. Pick the biggest one and look at Path to GC Roots. You will read a chain such as `static CACHE → HashMap → 2 million entries`.

For a cache, switch to Caffeine with a `maximumSize` and an expiry. A heap dump contains real customer data, tokens included, so delete it when you are done.

## Choosing G1 or ZGC and setting JVM flags

**Move to ZGC only when the leak is fixed, pauses still hurt p99, and there is CPU to spare.**

| | G1 (default) | ZGC |
| --- | --- | --- |
| Longest pause, JDK 25, 120 MB live data, 512 MB heap | 33 ms | 0.006 ms |
| How it works | Aims for pauses of about 200 ms | Does almost all its work alongside the app |
| Fits | Most web services, few cores or a busy CPU | When you can keep 10–20% more CPU spare |

Before JDK 27, a JVM that saw fewer than 2 CPUs or less than about 1.8 GB of memory picked Serial by itself, a collector that runs on one thread. Write `-XX:+UseG1GC` to be sure a small pod uses G1.

Flags for an ordinary service:

```bash
java -XX:MaxRAMPercentage=75 \
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \
     -jar app.jar
```

The heap takes 75% of the pod's limit and the rest is for memory outside it. When memory runs out, the JVM writes a heap dump and exits, because a JVM that has hit an OOM shouldn't be trusted any more.

## Telling OutOfMemoryError types and OOMKilled apart

**The words after the colon in an `OutOfMemoryError` tell you which memory area ran out, and it isn't always the heap.**

| Message | Cause |
| --- | --- |
| `Metaspace` | Too many classes, often after [redeploying many times on the same server](https://steelreed.com/en/posts/jvm-vung-nho-va-classloader/) |
| `direct buffer memory` | Buffers outside the heap, from Netty or NIO |
| The pod says `OOMKilled` | The kernel stopped the process because total memory went over the limit. No heap dump, see [its own post](https://steelreed.com/en/posts/bo-nho-ao-page-cache-va-jvm/) |

## Exercises

### Exercise 1: Configure the heap and G1 for a 2 GiB pod

The pod has a 2 GiB limit and runs JDK 25. An AI gives you these flags and writes "tuned for a 2 GiB container, low pauses, heap dumps on". Which flags will cause trouble, which are useless, and what is missing?

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC -Xmn512m -XX:MaxGCPauseMillis=50 \
     -XX:+ZGenerational -XX:+PrintGCDetails \
     -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
```

::::deep[Solution to Exercise 1]
The most dangerous one is `-Xmx2g`, exactly the pod's limit. Add anything outside the heap and it goes over, the pod is `OOMKilled`, and the heap dump is never written. Use `-XX:MaxRAMPercentage=75`.

`-Xmn512m` fixes the size of the young generation, while G1 needs to resize it to meet the 50 ms target. Remove it.

`-XX:+ZGenerational` is a ZGC flag and means nothing next to G1. It was retired in JDK 24, and on JDK 27 the JVM won't even start: `Unrecognized VM option 'ZGenerational'`. `-XX:+PrintGCDetails` still works but prints a warning; write `-Xlog:gc*` with a file.

What is missing is a `HeapDumpPath` on a volume, because otherwise the dump disappears with the pod, and `-XX:+ExitOnOutOfMemoryError`.

After the changes, run a load test in a 2 GiB pod, compare the memory in `kubectl top pod` with the limit, and compare p99 before and after.
::::

### Exercise 2: Find the memory leak in an unbounded exchange rate cache

After a release with an "in-memory exchange rate cache", the heap after collection goes from 500 MB to 1.6 GB in 5 hours under steady load. The log has a `Pause Full` every 3 minutes. `java.util.HashMap$Node` in the histogram goes from 1.2 to 1.9 million in 10 minutes. What do you do in the first 15 minutes, in what order, and what do you fix afterwards?

::::deep[Solution to Exercise 2]
Everything points to the new cache. Take the heap dump first, from an instance that is out of the load balancer, and roll back after that. Do it the other way round and the evidence dies with the old process. Don't raise `-Xmx`; the pod would only die a few hours later.

Then open the dump, and Path to GC Roots will show a `static` map holding the entries. Look at the keys while you are there: there are only a few hundred currency pairs, so millions of entries mean the key contains something that changes with every request, such as a time.

Fix the key, replace the map with Caffeine using `maximumSize` and an expiry, and run a load test for a few hours. Add an alert for when the heap after collection goes above 70%.
::::

## Useful phrases for interviews

- "Java uses **reachability from GC roots**, so cycles are collected; a leak is a **reference we forgot to drop**."
- "Young collections are cheap because their cost scales with the **live set**, not the garbage."
- "G1 is my **default**; I'd move to **ZGC** if GC pauses show up in our p99 and we have CPU headroom."
- "The number I watch is **old generation after GC**; if it keeps climbing, I suspect a leak."
- "The text after the colon in an OutOfMemoryError tells me **which memory area** ran out."
- "**OOMKilled is the kernel**, not the JVM; that's total RSS, not the heap."
- "I always run with **HeapDumpOnOutOfMemoryError and ExitOnOutOfMemoryError** in production."
- "In MAT I sort the dominator tree by **retained size** and follow the **path to GC roots**."
