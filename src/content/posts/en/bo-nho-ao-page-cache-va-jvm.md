---
title: "Virtual memory, page cache, swap and the JVM in containers"
description: "The pod's limit is 1 GiB and the heap uses only 600 MB, yet it is killed every evening and leaves no trace. The rest of the memory is outside the heap. How to measure it, what limit to set, and why a server with 212 MB free can be perfectly fine."
date: 2026-11-18
area: java-core
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [virtual-memory, page-cache, oom-killer, jvm-memory, false-sharing, cpu-cache]
---

> **Operating systems for backend engineers** series: [1. Kernel, processes and threads](/en/posts/he-dieu-hanh-kernel-process-thread) · **2. Virtual memory and the page cache** · [3. I/O models and epoll](/en/posts/io-model-epoll-va-file-descriptor)

:::summary
The kernel counts the memory of the whole process, and the heap is only part of it, so setting `-Xmx` equal to the container limit means it will be killed one day. Measure what is outside the heap with Native Memory Tracking before choosing a number. A low "free" column on Linux is normal; look at "available".
:::

::::sheet
### Virtual memory, page tables and the TLB
Every process has its own range of addresses, called **virtual memory**. The CPU's MMU uses page tables to turn them into physical addresses, and the TLB caches recent translations.

```mermaid
flowchart TD
  A["Process A: 0x2000"] --> PA["A's page table"]
  B["Process B: 0x2000"] --> PB["B's page table"]
  PA --> F7["Physical frame 7"]
  PB --> F3["Physical frame 3"]
```

### Page faults and how the kernel assigns RAM
A 1 GB `malloc` only reserves addresses; the first touch of a page causes a page fault and gets real RAM. So watch **RSS**, since a large VSZ is normal.

| Kind | When | Cost |
| --- | --- | --- |
| Minor fault | No disk needed | Microseconds |
| Major fault | Disk read: swap, first mmap read | Tens of µs to ms |

### Kernel memory reclaim and the OOM killer
Linux lets processes ask for more memory than there is RAM (overcommit). When RAM runs out, the kernel reclaims it in this order before killing a process.

- Drop clean page cache, write dirty pages to disk
- Push anonymous pages (heap, stack) to swap
- The **OOM killer** sends SIGKILL to the process with the highest `oom_score`
- A killed container shows `OOMKilled`, exit code 137, no heap dump

### JVM memory in a container
A JVM's RSS includes the heap, metaspace, code cache, thread stacks, direct buffers, GC and malloc. By default the maximum heap is 25% of the memory limit.

| | `OutOfMemoryError` | `OOMKilled` |
| --- | --- | --- |
| Who notices | JVM: heap full | Kernel: over `memory.max` |
| Heap dump | Yes | No |
| Fix | Analyse the heap dump | Measure with NMT, shrink heap |

### Page cache and CPU cache lines
The kernel keeps file contents in RAM, called the **page cache**, so a low `free` column is normal and `available` is the one to read. The CPU loads data in 64-byte cache lines.

- For containers, alert on the working set
- Kafka and PostgreSQL read fast thanks to the page cache
- False sharing is two frequently written variables on one cache line
- Cache coherence doesn't replace `volatile`

### Remember
- Set the memory limit to what NMT measures plus 20–30%.
- `MaxRAMPercentage=75` is common for ordinary web services.
- Add `-XX:+ExitOnOutOfMemoryError` so the JVM exits when the heap is full and gets restarted.
- Huge pages of 2 MB need 512 times fewer TLB entries than 4 KB pages.
### Interview points
- Why is RSS bigger than `-Xmx`? → It also counts metaspace, thread stacks, direct buffers, GC and malloc.
- `OutOfMemoryError` vs `OOMKilled`? → The JVM reports a full heap; `OOMKilled` is a SIGKILL from the kernel.
- Why `volatile` despite cache coherence? → Store buffers and the JIT can reorder; `volatile` gives happens-before.
### Common mistakes
- Letting a JVM use swap, so GC waits for the disk and 50 ms pauses become seconds.
- Alerting on VSZ when RSS is the number to watch.
- Alerting on `container_memory_usage_bytes` and mistaking page cache for a leak.
::::

A Spring Boot pod has a 1 GiB limit, runs with `-Xmx1g`, and restarts once every busy evening. The heap is only 600 MB, the log has no `OutOfMemoryError`, and there is no heap dump. Kubernetes says `OOMKilled`, exit code 137: 128 plus 9, meaning the kernel sent signal number 9, SIGKILL. The heap wasn't full, but the whole process had gone over its limit.

## JVM RSS includes the heap and memory outside it

**The kernel counts RSS, the real RAM of the whole process, so a pod can exceed its limit before the heap is full.**

Turn on Native Memory Tracking and run `jcmd` to see each part:

```text
$ java -XX:NativeMemoryTracking=summary -XX:MaxRAMPercentage=75 -jar app.jar
$ jcmd <pid> VM.native_memory summary    # read committed, not reserved
Java Heap   committed=512MB
Metaspace   committed=160MB
Thread      committed=125MB              # 250 threads
Other       committed=100MB              # direct buffers
```

Metaspace holds class descriptions, and direct buffers serve Netty or the Kafka client. These four lines are close to 900 MB with a heap of just 512, so `-Xmx1g` in a 1 GiB pod goes over sooner or later.

The 600 MB on the dashboard is only the part holding objects. Memory pages the heap touched earlier have usually not been given back to the kernel.

## Set MaxRAMPercentage for a JVM in a container

**For an ordinary web service, set the heap to 75% of the pod's limit, then run a load test and measure again.**

Without any setting, the JVM takes only 25% of the container limit as its heap:

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize     # inside a -m 512m container
   size_t MaxHeapSize = 134217728        # 128 MB = 25% of the limit
```

| Case | Heap setting |
| --- | --- |
| Ordinary web service | `-XX:MaxRAMPercentage=75`, which follows the pod's limit |
| Several hundred threads or many direct buffers | Lower than 75 |
| Small pod, such as 512 MB | Add up the parts as in Exercise 1. Leaving 25% gives only 128 MB, and Spring Boot's metaspace alone needs 100–200 MB |

Also add `-XX:MaxDirectMemorySize` to cap direct buffers, and `-XX:+ExitOnOutOfMemoryError` to make the JVM quit when the heap really is full, so the pod gets restarted.

## Virtual memory and the order the kernel reclaims RAM

**The kernel assigns real RAM only when a page is first touched, so watch RSS and don't worry about a large VSZ.**

Virtual memory is each process's own range of addresses, split into 4 KB pages. The VSZ or `reserved` column can reach tens of GB without harm. When RAM runs out, the kernel goes in this order:

```mermaid
flowchart LR
  P["Process: virtual addresses"] --> M["MMU + page table"]
  M --> R["Physical RAM"]
  R -->|"runs out"| C["drop page cache"]
  C --> S["swap"]
  S --> K["OOM killer: exit 137"]
```

1. Drop the page cache, the RAM that holds file contents, because those can be read from disk again.
2. Push some of the processes' pages out to swap on disk.
3. If that still isn't enough, pick a process to kill.

Turn swap off on machines that run JVMs. The garbage collector walks the whole heap and waits for the disk on every page in swap, so a 50 ms pause becomes several seconds.

## Low free memory from page cache: read the available column

**A low `free` column is normal, because Linux uses idle RAM to keep files it has read. The usable RAM is under `available`.**

Someone runs `free -m` on the node and suggests buying more RAM:

```text
$ free -m
Mem:  total 15890  used 6120  free 212  buff/cache 9558  available 9310
```

| Where | Don't rely on | Look at |
| --- | --- | --- |
| Server | `free`: 212 MB | `available`: more than 9 GB |
| Container | `container_memory_usage_bytes`: includes page cache, so an app that reads many files looks like a leak | `container_memory_working_set_bytes`: the kubelet uses it to decide when to evict a pod |

PostgreSQL and Kafka owe much of their speed to the page cache, so on a Kafka machine don't give the JVM too large a heap.

## Exercises

### Exercise 1: Work out a memory limit for a Spring Boot service

A Spring Boot service, measured under real load: about 400 MB of live data on the heap after a full GC, 160 MB of metaspace, around 250 threads, around 100 MB of direct memory. An AI suggests `-Xmx1g` with a `1Gi` limit. What numbers do you suggest, and what do they add up from?

::::deep[Solution 1]
A limit equal to the heap brings back the story from the start of this post. Add up the parts:

| Part | Estimate |
| --- | --- |
| Heap (~2.5× live data) | 1,024 MB |
| Metaspace | 160 MB |
| Code cache | 80 MB |
| Thread stacks (250 × ~0.5 MB) | 125 MB |
| Direct buffers (capped by `MaxDirectMemorySize=128m`) | 100 MB |
| GC, malloc, everything else | 160 MB |
| Total | ~1.65 GB |

With 20% to spare that makes a `2Gi` limit, keeping `-Xmx1g`. The heap is 2.5 times the live data so that the garbage collector doesn't have to run too often. Run it for real for a week and compare with NMT and the working set, because these numbers are still estimates.
::::

### Exercise 2: Handle a pod that is OOMKilled every evening

Back to the pod that is killed every evening: `Reason: OOMKilled, Exit Code: 137`, heap 600 MB, `-Xmx1g`, limit `1Gi`. Customers are affected right now. What do you do immediately, and what do you do this week so that it doesn't come back?

::::deep[Solution 2]
Right now, raise the limit to `1.5Gi`. If the node has no room, lower `-Xmx` to 700m and accept that the garbage collector will run more often. Either one is only there to stop the restarts.

During the week, turn on NMT, measure each part at the busy hour, and set the limit and `-Xmx` again as in Exercise 1. Put a ceiling on direct buffers, and an alert at 85% of the limit on the working set.

If memory keeps climbing for days after you raise the limit, there is a memory leak outside the heap. Take `VM.native_memory` twice, a few hours apart, and see which line has grown.
::::

## Useful phrases for interviews

- "Virtual size is just reserved address space; what the container limit cares about is RSS, or the working set."
- "The heap is only one slice of a JVM's footprint; metaspace, thread stacks and direct buffers add a few hundred megabytes."
- "Exit code 137 with no stack trace tells me the kernel killed the process, not the JVM."
- "I'd rather leave RAM to the page cache than give a Kafka broker a huge heap."
- "I alert on the working set, because usage includes page cache the kernel can drop."
- "Swap and garbage collection don't mix: a full GC touching swapped-out pages turns a pause into seconds."
- "Coherence works per cache line, so two hot counters next to each other can slow each other down."
- "The Java Memory Model is what turns hardware coherence into guarantees I can reason about."
