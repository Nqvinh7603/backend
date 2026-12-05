---
title: "Virtual memory, page cache, swap and the JVM in containers"
description: "Virtual memory, page tables, the TLB and page faults; overcommit, swap and the OOM killer; why a JVM's RSS is bigger than its heap and how to size a container memory limit; the page cache and mmap; CPU caches, cache lines, false sharing and why the Java Memory Model exists."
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
```mermaid
flowchart LR
  P["Process: virtual addresses"] --> M["MMU + page table"]
  M --> R["Physical RAM"]
  R -->|"runs out"| C["drop page cache"]
  C --> S["swap"]
  S --> K["OOM killer: exit 137"]
```

- The MMU translates virtual addresses through the **page table**; real RAM is assigned only on first touch. Watch RSS, not VSZ.
- Out of RAM: the kernel drops page cache, pushes to swap, then the **OOM killer** kills a process (in a container: exit 137).
- A JVM's RSS = heap + a few hundred MB off-heap; the default heap is only 25% of the memory limit.
- Low "free" RAM is normal: look at `available`, and in containers at the working set.
- Two hot variables sharing a 64-byte **cache line** make two threads as slow as fighting over one (false sharing).

**Read on if:** your Java pod has been `OOMKilled` with heap to spare, or you're about to set a memory limit for a service.
:::

::::sheet
### What virtual memory is
Every process has its own **virtual address space**. The CPU's **MMU** translates it to physical addresses through page tables (pages are usually 4 KB); the **TLB** caches recent translations.

```mermaid
flowchart TD
  A["Process A: 0x2000"] --> PA["A's page table"]
  B["Process B: 0x2000"] --> PB["B's page table"]
  PA --> F7["Physical frame 7"]
  PB --> F3["Physical frame 3"]
```

### Lazy allocation and page faults
`malloc` of 1 GB only reserves space; the first touch causes a **page fault** and real RAM. A large VSZ is fine; **RSS** is what matters.

| Kind | When | Cost |
| --- | --- | --- |
| Minor fault | No disk needed | Microseconds |
| Major fault | Disk read: swap, first mmap read | Tens of µs to ms |

### When RAM runs out
Linux lets you ask for more than the RAM it has (**overcommit**). When real RAM runs low, the kernel reclaims in order before killing anything.

- Drop clean page cache, write dirty pages to disk
- Push anonymous pages (heap, stack) to swap
- The **OOM killer** sends SIGKILL to the highest `oom_score`
- Container: `OOMKilled`, exit 137, no heap dump

### The JVM in a container
A JVM's RSS = heap + metaspace + code cache + thread stacks + direct buffers + GC + malloc. The default heap is only **25%** of the memory limit.

| | `OutOfMemoryError` | `OOMKilled` |
| --- | --- | --- |
| Who notices | JVM: heap full | Kernel: over `memory.max` |
| Heap dump | Yes | No |
| Fix | Analyse the heap dump | Measure with NMT, shrink heap |

### Page cache and CPU cache
The kernel keeps file contents in RAM (**page cache**), so low "free" RAM is normal: read the `available` column. The CPU loads 64-byte **cache lines**.

- Containers: alert on working set, not usage
- Kafka and PostgreSQL rely on the OS page cache
- False sharing: two hot variables on one cache line
- Coherence doesn't replace `volatile`: only the JMM gives happens-before

### Remember
- Memory limit = measure with NMT, then add 20–30%.
- `MaxRAMPercentage=75` is common for ordinary web services.
- Add `-XX:+ExitOnOutOfMemoryError` so the JVM dies and gets restarted.
- Huge pages cut the TLB entries needed by 512×.
### Interview points
- Why is RSS bigger than `-Xmx`? → Metaspace, threads, direct buffers, GC, malloc too.
- `OutOfMemoryError` vs `OOMKilled`? → JVM reports full heap, versus kernel SIGKILL.
- Coherence exists, so why `volatile`? → Store buffers, JIT reordering; need happens-before.
### Common mistakes
- Letting a JVM use swap: GC touches swapped heap, 50 ms pauses become seconds.
- Panicking over a large VSZ; RSS is what to watch.
- Alerting on `container_memory_usage_bytes`, mistaking page cache for a leak.
::::

## 1. The problem

A Spring Boot pod with a 1 GiB limit and `-Xmx1g` gets `OOMKilled` every evening, though the heap dashboard shows 600 MB. No heap dump, no `OutOfMemoryError`. Meanwhile `free -m` on the node reports 212 MB "free" and someone asks for more RAM.

## 2. Key idea

Every process sees its own **virtual address space**; the kernel's page table maps each 4 KB page to real RAM, assigned only when the page is first touched (**page fault**). When RAM runs low the kernel reclaims in order: drop clean **page cache**, push heap pages to **swap**, finally SIGKILL a process. In a container, the limit is the cgroup's `memory.max`.

| | `OutOfMemoryError: Java heap space` | Container `OOMKilled` (exit 137) |
| --- | --- | --- |
| Who detects it | the JVM: heap full after GC | the kernel: cgroup RSS over the limit |
| Heap dump | yes (`-XX:+HeapDumpOnOutOfMemoryError`) | no: SIGKILL |
| Cause | heap leak, small `-Xmx` | heap + off-heap over the limit |
| Fix | analyze the heap dump | shrink heap relative to the limit, measure with NMT |

### 2.1 What share of the limit should the heap get?

RSS is heap plus **metaspace** (100–200 MB for Spring Boot), code cache, thread stacks, direct buffers (Netty, Kafka client) and GC structures.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Default 25% | not measured yet, want safety | big pods: 2 GB gets a 512 MB heap |
| `-XX:MaxRAMPercentage=75` | typical web services | lots of direct memory or threads |
| Fixed `-Xmx` | measured under real load | the limit changes often (two places to edit) |
| Swap on JVM nodes | | always avoid: GC touching swapped pages turns 50 ms pauses into seconds |

## 3. In Java

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize     # inside a -m 512m container
   size_t MaxHeapSize = 134217728        # 128 MB = 25% of the limit

$ java -XX:NativeMemoryTracking=summary -XX:MaxRAMPercentage=75 -jar app.jar
$ jcmd <pid> VM.native_memory summary    # read committed, not reserved
Java Heap   committed=512MB
Class       committed=160MB              # metaspace
Thread      committed=125MB              # 250 threads
Other       committed=100MB              # direct buffers

$ free -m
Mem:  total 15890  used 6120  free 212  buff/cache 9558  available 9310
                                          # ~9 GB left: page cache can be dropped
```

Flags worth having: `-XX:+ExitOnOutOfMemoryError`, and `-XX:MaxDirectMemorySize` if you use many direct buffers. Other languages: Go sets `GOMEMLIMIT` to the limit; Node.js sets `--max-old-space-size`.

::::deep[Page cache, mmap and false sharing]
- **Page cache**: `write()` only changes the page in RAM and marks it dirty; it reaches disk seconds later unless you `fsync()`. Later reads skip the disk. PostgreSQL and Kafka rely on it, so don't give a Kafka broker's JVM a huge heap.
- Page cache counts toward container memory: alert on `container_memory_working_set_bytes`, the number kubelet uses to evict pods, not on usage.
- **mmap** (`FileChannel.map()`) maps a file into memory: reading the array reads page cache, no syscall, no copy.
- **False sharing**: L1 and L2 are per core and synchronized per 64-byte cache line. Two threads writing adjacent variables keep invalidating each other's line. Fix with padding or `@Contended`; `LongAdder` does exactly this.
::::

## 4. Working with AI

**Hand to AI:** reading NMT output and `kubectl describe pod`, building a memory budget table from measurements, writing a Prometheus alert on the working set.

**Check yourself in AI-written config:**

- [ ] `-Xmx` (or `MaxRAMPercentage`) leaves at least 25–30% of the limit for off-heap memory.
- [ ] The limit is based on measurements under real load (RSS, NMT committed), not on `-Xmx`.
- [ ] Nodes running JVMs have swap off, or a very low `vm.swappiness`.
- [ ] Container memory alerts use the working set, not `free` or usage.

## 5. Exercises

### Exercise 1: Compute a memory limit

A Spring Boot service under real load: ~400 MB live data on the heap after a full GC, 160 MB metaspace, ~250 threads, ~100 MB direct memory. The AI proposes `-Xmx1g` and a `1Gi` limit. Review it and give your numbers.

::::deep[Solution 1]
A `1Gi` limit equal to the heap is a guaranteed `OOMKilled`. Add up the parts:

| Part | Estimate |
| --- | --- |
| Heap (~2.5× live data) | 1,024 MB |
| Metaspace | 160 MB |
| Code cache | 80 MB |
| Thread stacks (250 × ~0.5 MB) | 125 MB |
| Direct buffers (capped by `MaxDirectMemorySize=128m`) | 100 MB |
| GC + malloc + other | 160 MB |
| **Total** | **~1.65 GB** |

Add 20% headroom: limit `2Gi`, `-Xmx1g`. Recheck with NMT and the working set after a week in production.
::::

### Exercise 2: Read an incident

The pod from section 1: `kubectl describe pod` shows `Last State: Terminated, Reason: OOMKilled, Exit Code: 137`. Heap dashboard 600 MB, `-Xmx1g`, limit `1Gi`. Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 2]
- **Diagnosis:** the kernel killed the process because RSS exceeded the limit; 600 MB of heap plus metaspace, stacks and direct buffers passed 1 GiB. No heap dump because SIGKILL gives the JVM no chance.
- **15 minutes:** raise the limit to `1.5Gi` (or lower `-Xmx` to 700m) to stop the restarts.
- **Root fix:** enable NMT, measure each region under real load, reset `-Xmx` and the limit as in Exercise 1; add `MaxDirectMemorySize` and a working-set alert at 85% of the limit.
::::

## Summary

- Virtual memory is assigned lazily: watch RSS, not VSZ.
- Reclaim order: page cache, swap, OOM killer.
- `OutOfMemoryError` leaves a heap dump; `OOMKilled` (exit 137) doesn't.
- Memory limit = heap + off-heap, measured with NMT, plus 20–30%.
- JVMs and swap don't mix; low "free" RAM is normal.

Further reading: [I/O models and epoll](/en/posts/io-model-epoll-va-file-descriptor).

## Useful phrases for interviews

- "Virtual size is just reserved address space; what the container limit cares about is RSS, or the working set."
- "The heap is only one slice of a JVM's footprint; metaspace, thread stacks and direct buffers add a few hundred megabytes."
- "Exit code 137 with no stack trace tells me the kernel killed the process, not the JVM."
- "I'd rather leave RAM to the page cache than give a Kafka broker a huge heap."
- "I alert on the working set, because usage includes page cache the kernel can drop."
- "Swap and garbage collection don't mix: a full GC touching swapped-out pages turns a pause into seconds."
- "Coherence works per cache line, so two hot counters next to each other can slow each other down."
- "The Java Memory Model is what turns hardware coherence into guarantees I can reason about."
