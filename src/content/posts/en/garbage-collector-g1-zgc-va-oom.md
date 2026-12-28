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

An ordering API has a p99 of 120 ms, but about every 40 minutes it jumps to 900 ms. After 6 hours the pod dies with `OutOfMemoryError: Java heap space`. The team raises `-Xmx` from 2g to 4g and goes home. The pod still dies, this time after 14 hours.

If more memory only buys more time, something is piling up. On the graph, the heap level right after each collection goes from 600 MB to 1.7 GB over those 6 hours, while the request rate stays flat.

## The JVM keeps whatever it can still reach

The JVM cleans up by looking for what is still in use. It starts from a few places that are certainly alive, called GC roots: local variables of running threads, `static` fields, the threads themselves. From there it follows every reference. Anything it can't reach is dropped, even two objects that point at each other.

It has no idea whether you still need an object. If a `static Map` serves as a cache and entries are added but never removed, every entry can still be reached. That is what a memory leak is in Java: data that has done its job but is still held by someone.

The jump to 900 ms has the same root. While cleaning, the collector has to stop the app for a while (stop-the-world) to trace and copy the live objects. The length of the stop follows the amount of live data, so the more piles up, the longer each stop gets.

Most objects die very early, so new ones go into a young area that is cleaned often and quickly. Those that survive several rounds move to the old area, where cleaning costs much more. That is where leaks live.

## Reading one line of GC log

Turn the log on with `-Xlog:gc*` and each collection writes a line like this:

```text
[0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

There were 219 MB before, 147 MB after, the heap has currently claimed 512 MB from the machine, and the app stopped for 30.6 ms. The number to follow is the middle one. A heap that fills up and drops back to the same level is normal. If the level after collection creeps up every hour under the same load, go looking for a leak. `Pause Full` lines every few minutes mean you are close to the edge.

## Finding who holds it

1. Run `jcmd <pid> GC.class_histogram | head -20` twice, a few minutes apart. A class whose object count keeps rising is a suspect.
2. Take one instance out of the load balancer and run `jcmd <pid> GC.heap_dump /dumps/app.hprof`. The app freezes for anything from a few seconds to a few tens of seconds.
3. Open the file in Eclipse MAT, go to Dominator Tree and sort by retained size, which is how much memory would come back if that object disappeared.
4. Pick the biggest one and look at Path to GC Roots. You will read a chain such as `static CACHE → HashMap → 2 million entries`.

For a cache, switch to Caffeine with a `maximumSize` and an expiry. A heap dump contains real customer data, tokens included, so delete it when you are done.

## Only then choose a collector

If the leak is gone and p99 still suffers from the pauses, changing the collector is worth considering. The default is G1, which aims for pauses of about 200 ms and suits most web services. ZGC does almost all of its work alongside the app: measured on JDK 25 with 120 MB of live data and a 512 MB heap, the longest pause was 33 ms for G1 and 0.006 ms for ZGC. In return it uses more CPU, so keep 10–20% spare. With few cores or a busy CPU, stay on G1.

There is one common surprise. Before JDK 27, a JVM that saw fewer than 2 CPUs or less than about 1.8 GB of memory picked Serial by itself, a collector that runs on one thread. Your small pod may be running Serial without anyone knowing. Write `-XX:+UseG1GC` and you don't have to guess.

These are the flags I use for an ordinary service:

```bash
java -XX:MaxRAMPercentage=75 \
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \
     -jar app.jar
```

The heap takes 75% of the pod's limit and the rest is left for everything outside it. When memory runs out, the JVM writes a heap dump and exits, because a JVM that has hit an OOM shouldn't be trusted any more.

## Read the words after the colon

An `OutOfMemoryError` may have nothing to do with the heap. `Metaspace` means too many classes, often after [redeploying many times on the same server](https://steelreed.com/en/posts/jvm-vung-nho-va-classloader/). `direct buffer memory` means buffers outside the heap, from Netty or NIO. If the pod says `OOMKilled`, the kernel stopped the process because total memory went over the limit. There is no heap dump to look at, and that has [a post of its own](https://steelreed.com/en/posts/bo-nho-ao-page-cache-va-jvm/).

## Exercises

### Exercise 1: Flags for a 2 GiB pod

The pod has a 2 GiB limit and runs JDK 25. An AI gives you these flags and writes "tuned for a 2 GiB container, low pauses, heap dumps on". Which flags will cause trouble, which are useless, and what is missing?

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC -Xmn512m -XX:MaxGCPauseMillis=50 \
     -XX:+ZGenerational -XX:+PrintGCDetails \
     -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
```

::::deep[Solution to Exercise 1]
The most dangerous one is `-Xmx2g`, exactly the pod's limit. Add anything outside the heap and it goes over, the pod is `OOMKilled`, and the heap dump is never written. Use `-XX:MaxRAMPercentage=75`.

`-Xmn512m` fixes the size of the young area, while G1 needs to resize it to meet the 50 ms target. Remove it.

`-XX:+ZGenerational` is a ZGC flag and means nothing next to G1. It was retired in JDK 24, and on JDK 27 the JVM won't even start: `Unrecognized VM option 'ZGenerational'`. `-XX:+PrintGCDetails` still works but prints a warning; write `-Xlog:gc*` with a file.

What is missing is a `HeapDumpPath` on a volume, because otherwise the dump disappears with the pod, and `-XX:+ExitOnOutOfMemoryError`.

After the changes, run a load test in a 2 GiB pod, compare the memory in `kubectl top pod` with the limit, and compare p99 before and after.
::::

### Exercise 2: The exchange rate cache

After a release with an "in-memory exchange rate cache", the heap after collection goes from 500 MB to 1.6 GB in 5 hours under steady load. The log has a `Pause Full` every 3 minutes. `java.util.HashMap$Node` in the histogram goes from 1.2 to 1.9 million in 10 minutes. What do you do in the first 15 minutes, in what order, and what do you fix afterwards?

::::deep[Solution to Exercise 2]
Everything points to the new cache. Take the heap dump first, from an instance that is out of the load balancer, and roll back after that. Do it the other way round and the evidence dies with the old process. Don't raise `-Xmx`; it only moves the crash into the night.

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
