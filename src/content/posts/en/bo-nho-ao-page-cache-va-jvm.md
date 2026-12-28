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

A Spring Boot pod has a 1 GiB limit and runs with `-Xmx1g`. Every busy evening it restarts once. The dashboard shows a heap of only 600 MB, there is no `OutOfMemoryError` in the log, and no heap dump. Kubernetes leaves a single word: `OOMKilled`, exit code 137.

137 is 128 plus 9, which means the kernel sent the process signal number 9, SIGKILL. The JVM got no warning and had no time to write anything. When the heap is full, the JVM is the one that notices, so it throws an `OutOfMemoryError` and can write a heap dump. Here the heap wasn't full, but the process as a whole had gone over its allowance.

## JVM RSS includes the heap and memory outside it

The heap only holds your objects. The JVM also needs room for class descriptions (metaspace), the machine code the JIT produces, a stack for every thread, buffers for Netty or the Kafka client, and the garbage collector's own data. The kernel adds up all the real RAM in use, and that total is called RSS.

You don't have to guess at each part, because the JVM can report them. Turn on Native Memory Tracking and run `jcmd`:

```text
$ java -XX:NativeMemoryTracking=summary -XX:MaxRAMPercentage=75 -jar app.jar
$ jcmd <pid> VM.native_memory summary    # read committed, not reserved
Java Heap   committed=512MB
Metaspace   committed=160MB
Thread      committed=125MB              # 250 threads
Other       committed=100MB              # direct buffers
```

These four lines are already close to 900 MB, with a heap of just 512. With `-Xmx1g` the heap is allowed to grow as large as the pod's entire limit, so sooner or later the process goes over it. The 600 MB line on the dashboard is falsely comforting too: it is the part that holds objects, while memory pages the heap touched earlier have usually not been given back to the kernel.

## Set MaxRAMPercentage for a JVM in a container

If you don't configure the heap size, the JVM takes 25% of the container limit as its heap:

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize     # inside a -m 512m container
   size_t MaxHeapSize = 134217728        # 128 MB = 25% of the limit
```

That is safe and wasteful. A 2 GB pod gets a 512 MB heap. For an ordinary web service I set `-XX:MaxRAMPercentage=75`, then run a load test and measure again. It follows the pod's limit, so there is only one place to change. For an app with several hundred threads or a lot of direct buffers, 75 is too much, so go lower.

The smaller the pod, the less this percentage can be trusted, because Spring Boot's metaspace needs 100–200 MB whether the heap is big or small. In a 512 MB pod, leaving 25% gives 128 MB, which usually isn't enough. In that case add up the parts as in Exercise 1.

Two more flags help. `-XX:MaxDirectMemorySize` puts a ceiling on buffers outside the heap. `-XX:+ExitOnOutOfMemoryError` makes the JVM quit when the heap really is full, so the pod gets restarted.

## Virtual memory and the order the kernel reclaims RAM

Every process sees a range of addresses of its own, called virtual memory. The kernel keeps a table linking each 4 KB page of it to real RAM, and only assigns the RAM when a page is touched for the first time. That is why the VSZ or `reserved` column can reach tens of GB without any harm. The number to worry about is RSS.

When RAM runs out, the kernel goes in this order:

```mermaid
flowchart LR
  P["Process: virtual addresses"] --> M["MMU + page table"]
  M --> R["Physical RAM"]
  R -->|"runs out"| C["drop page cache"]
  C --> S["swap"]
  S --> K["OOM killer: exit 137"]
```

It drops the page cache first, the RAM that holds file contents, because those can be read from disk again. Then it pushes some of the processes' pages out to swap on disk. Only when nothing else is left does it pick a process to kill.

For a JVM, swap is worse than being killed. The garbage collector has to walk through the whole heap, it waits for the disk on every page that sits in swap, and a 50 ms pause turns into several seconds. Turn swap off on machines that run JVMs.

## Low free memory from page cache: read the available column

During the investigation, someone runs `free -m` on the node and suggests buying more RAM:

```text
$ free -m
Mem:  total 15890  used 6120  free 212  buff/cache 9558  available 9310
```

The `free` column says only 212, but most of the 9,558 MB under `buff/cache` is page cache. When Linux has idle RAM it uses it to keep files it has read, and gives it up when someone needs it. The column to look at is `available`, with more than 9 GB left. PostgreSQL and Kafka owe much of their speed to this cache, so on a Kafka machine don't give the JVM too large a heap.

Containers are easy to misread in the same way. Page cache is counted in `container_memory_usage_bytes`, so an app that reads many files looks as if it were leaking. Alert on `container_memory_working_set_bytes`, the number the kubelet uses when it decides to evict a pod.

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
