---
title: "Virtual memory, page cache, swap and the JVM in containers"
description: "Virtual memory, page tables, the TLB and page faults; overcommit, swap and the OOM killer; why a JVM's RSS is bigger than its heap and how to size a container memory limit; the page cache and mmap; CPU caches, cache lines, false sharing and why the Java Memory Model exists."
date: 2026-11-18
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [virtual-memory, page-cache, oom-killer, jvm-memory, false-sharing, cpu-cache]
---

> **Operating systems for backend engineers** series: [1. Kernel, processes and threads](/en/posts/he-dieu-hanh-kernel-process-thread) · **2. Virtual memory and the page cache** · [3. I/O models and epoll](/en/posts/io-model-epoll-va-file-descriptor)

A Java pod gets `OOMKilled` while its heap is only half full; `free -m` shows 200 MB "free" and nobody cares; two threads incrementing two unrelated variables run three times slower. This post explains all three, and how to size the memory limit for a Java service. Read [part 1](/en/posts/he-dieu-hanh-kernel-process-thread) (processes, kernel mode) first.

:::summary
- The MMU translates virtual addresses through page tables; the TLB caches the translations.
- Lazy allocation: only the first touch brings real RAM. Watch RSS, not VSZ.
- Out of RAM: drop page cache, swap, then the OOM killer (container: exit 137).
- A JVM's RSS = heap + off-heap; the default heap is 25% of the limit, measure with NMT.
- Low "free" RAM is normal: read `available`, and the working set in a container.
- Trap #1: a JVM with swap. GC touches swapped-out heap and a 50 ms pause becomes seconds.
- Coherence works per 64-byte cache line: two hot variables on one line cause false sharing.

**Picture it:** every hotel guest has a "room 201" on paper; the front desk (MMU) looks up the ledger (page table) for the real room, and prepares it only when the guest walks in.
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

## 1. Virtual memory

**Key idea:** the MMU inside the CPU translates virtual addresses to physical ones using page tables the kernel builds.

The same address `0x2000` in A and B points to two different **frames** (physical page slots). Memory is split into **pages**, usually 4 KB.

```mermaid
flowchart LR
  A[Process A: virtual address 0x2000] --> PTA[A's page table]
  B[Process B: virtual address 0x2000] --> PTB[B's page table]
  PTA --> F7[Physical frame 7]
  PTB --> F3[Physical frame 3]
```

- Page table entry bits (present, writable, user mode, NX) block writes to code and running code from data.
- The **TLB** (translation lookaside buffer) caches recent translations; **huge pages** (2 MB or 1 GB) cut the TLB entries needed by 512×.

::::deep[Multi-level page tables, TLB limits and transparent huge pages]
On x86-64 the page table has 4 levels (5 on newer CPUs), so one translation can cost up to 4 memory reads. The TLB only has tens to a few thousand entries. With 4 KB pages, 64 TLB entries cover just 256 KB; an 8 GB heap accessed randomly misses the TLB constantly.

:::tradeoff[Transparent huge pages: on for the JVM, off for Redis and many databases]{level=senior}
**THP** (transparent huge pages): the kernel merges contiguous 4 KB pages into 2 MB pages on its own.

- **Large JVM heap:** fewer TLB misses, from a few percent to over ten percent faster for memory-heavy workloads. Enable it just for the JVM with `-XX:+UseTransparentHugePages` (when THP is in `madvise` mode).
- **Redis, MongoDB, many databases:** recommend turning it **off**. Background merging causes unpredictable stalls, and with copy-on-write after `fork()` every write copies 2 MB instead of 4 KB.
- The safe default on shared servers is `madvise`: only processes that ask get huge pages.
:::
::::

::::deep[What happens without virtual memory]
Process A writes `x = 1` at `0x2000`, process B writes `x = 2` at the same spot, and A reads back B's value. The attribute bits also stop user mode reading kernel memory. The TLB means the page table isn't walked on every access.
::::

### Page faults

**Key idea:** `malloc` or `mmap` of 1 GB only reserves space; the first touch raises a page fault, and the kernel assigns a frame and resumes.

| Kind | When | Cost |
|---|---|---|
| **Minor fault** | no disk: a fresh frame, or the page is already cached | about a microsecond |
| **Major fault** | disk read: a swapped-out page, or an mmap'd file read for the first time | tens of µs (NVMe) to ms (HDD) |

Measure with `ps -o min_flt,maj_flt -p <pid>` or `pidstat -r`. Constant major faults mean the service is short on RAM.

::::deep[Starting a JVM with no page faults on the heap]
:::til[`-XX:+AlwaysPreTouch` pays the heap's page faults up front]{level=senior}
The heap only becomes real RAM when first touched, so latency is higher for the first minutes after startup. `-XX:+AlwaysPreTouch` makes the JVM touch the whole heap at startup: a few seconds slower for a heap of tens of GB, but RSS equals the heap from the start and there are no page faults while serving. If the container lacks RAM, it dies at startup instead of at peak traffic.
:::
::::

## 2. Needing more than RAM: overcommit, swap and the OOM killer

**Key idea:** Linux lets processes ask for more than RAM (overcommit); when RAM runs out, the kernel reclaims step by step up to the OOM killer.

:::pitfall[Virtual memory is not "RAM plus swap"]{level=mid}
An x86-64 process has up to 128 TB of virtual addresses; a JVM with `-Xmx1g` has a VSZ of several GB but an RSS of a few hundred MB. RAM plus swap only limits memory that **has been touched and can't be dropped**: watch RSS, or the working set in a container.
:::

`vm.overcommit_memory`: 0 is a heuristic (default), 1 always says yes, 2 is strict. When RAM runs out, the kernel **reclaims** in this order:

| Step | What the kernel does |
| --- | --- |
| 1 | Drop clean **page cache**, write dirty pages back to disk |
| 2 | Push **anonymous** pages (heap, stack) to **swap**; `vm.swappiness` (default 60) balances steps 1 and 2 |
| 3 | The **OOM killer** SIGKILLs the process with the highest `oom_score` |

:::pitfall[Swap and a garbage collector are the worst possible pair]{level=senior}
GC walks most of the heap, and touching swapped-out pages means thousands of major faults: a 50 ms pause becomes seconds. Disable swap or set `vm.swappiness` very low; Kubernetes runs nodes without swap by default.
:::

In a container the limit is the cgroup's `memory.max` (Kubernetes' `resources.limits.memory`). Going over runs the OOM killer **inside that cgroup**: the pod shows `OOMKilled`, exit code 137.

| | `java.lang.OutOfMemoryError: Java heap space` | Container `OOMKilled` (exit 137) |
|---|---|---|
| Who detects it | the JVM: heap full after GC | the kernel: cgroup RSS over `memory.max` |
| Heap dump | yes (`-XX:+HeapDumpOnOutOfMemoryError`) | no: SIGKILL |
| Cause | a heap leak, `-Xmx` too small | heap + off-heap over the limit |
| Fix | analyze the heap dump | shrink the heap relative to the limit, measure with NMT |

::::deep[Overcommit, swap and OOM in detail]
- Full table: a JVM OOM has a stack trace; with SIGKILL the JVM can't react. The typical cause of `OOMKilled` is heap plus off-heap memory over the limit.
- A JVM's VSZ is several GB because it reserves space for the heap, metaspace, code cache and every thread's stack.
- The common line "virtual memory = physical memory + swap" is misleading: 128 TB is far more than RAM plus swap.
- VSZ is virtual size; RSS is memory actually in use. A virtual page can come from RAM, swap, or a file on disk (program code, mmap'd files). Don't panic over a big VSZ.
- Clean page cache can be reread from disk, so it can be dropped; anonymous pages have no file behind them. The highest `oom_score` is roughly the process using the most RAM.
- Swap suits rarely used data, like the pages of a daemon that sleeps all day; a JVM heap is the opposite (especially a full GC or the marking phase). If you want headroom, put it in RAM and size the heap correctly.
- A cgroup is a group of processes the kernel limits together.
- Exit 137 is one of the "signatures" for recognising an incident pattern fast on call; the table of eight common backend incident patterns is in the [incident handling and postmortems post](/en/posts/xu-ly-su-co-va-postmortem).
::::

## 3. The JVM in a container: the heap is only one part

**Key idea:** RSS = heap + a few hundred MB off-heap; the default heap is 25% of the limit, measure with Native Memory Tracking (NMT).

| Region | Notes |
| --- | --- |
| **Heap** (`-Xmx`) | |
| **Metaspace** | Class metadata; a large Spring Boot app uses 100–200 MB |
| **Code cache** | JIT-compiled code, up to 240 MB by default |
| **Thread stacks** | 1 MB virtual reserved per thread, a few hundred KB touched |
| **Direct buffers** | `ByteBuffer.allocateDirect`, Netty, the Kafka client; also mmap'd regions |
| GC and `malloc` | G1's remembered sets and card table (a few percent of the heap); glibc arenas, native libraries |

Verifying the 25% (`MaxRAMPercentage=25`) in a `-m 512m` container (JDK 21):

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize
   size_t MaxHeapSize = 134217728       # 128 MB = 25% of 512 MB
$ java -XX:MaxRAMPercentage=75 -XX:+PrintFlagsFinal -version | grep MaxHeapSize
   size_t MaxHeapSize = 402653184       # 384 MB
```

In the NMT run below, the heap has committed 8 MB but RSS is already 152 MB. Read **committed** and RSS; the nearly 2 GB reserved is only held address space.

::::deep[NMT experiment: 64 MB of direct buffers and 200 threads in a 512 MB container]
The test program has a 128 MB max heap, allocates 64 MB of direct buffers and starts 200 sleeping threads, in a `-m 512m` container:

```text
$ java -Xmx128m -XX:NativeMemoryTracking=summary NativeMem &
maxHeap=123 MB, heapCommitted=7 MB
VmRSS:   155644 kB
Threads: 213
$ jcmd <pid> VM.native_memory summary scale=MB
Total: reserved=1967MB, committed=118MB
-  Java Heap (reserved=128MB, committed=8MB)
-      Class (reserved=1024MB, committed=0MB)
-     Thread (reserved=425MB, committed=22MB)
-       Code (reserved=242MB, committed=7MB)
-      Other (reserved=64MB, committed=64MB)
- Metaspace (reserved=64MB, committed=1MB)
```

"Other" at 64 MB is the direct buffers. 213 threads **reserve** 425 MB but **commit** only 22 MB.
::::

:::tradeoff[What fraction of the memory limit should the heap get]{level=senior}
| Option | When | Downside |
| --- | --- | --- |
| Default 25% | Safe | Wasteful: a 2 GB pod gets a 512 MB heap |
| `MaxRAMPercentage=75` | Ordinary web service | Not enough with lots of direct memory or threads |
| Fixed `-Xmx` (`-Xmx1g`, 1.5 GB limit) | Already measured | Changing the limit means editing two places |

Measure under real load (RSS/working set, NMT), limit = measurement + 20–30%. Add `-XX:+ExitOnOutOfMemoryError`, and `-XX:MaxDirectMemorySize` if direct memory is heavy.
:::

::::deep[Off-heap regions and JVM flags in detail]
- Heavy direct memory: Netty, gRPC, a Kafka client with big batches.
- With `MaxRAMPercentage=75` the other 25% covers metaspace, code cache, a few hundred threads and GC.
- `-XX:+ExitOnOutOfMemoryError` makes the JVM die and get restarted instead of limping on after an OOM.
- Where to put this flag in the image, a multi-stage Dockerfile and how to read `OOMKilled`: [Docker for Spring Boot](/en/posts/docker-cho-spring-boot).
::::

## 4. The page cache and mmap

**Key idea:** the kernel keeps file contents in RAM, so "free" RAM is almost always page cache, and that's a good thing.

| | What the kernel does |
| --- | --- |
| **Read** | Disk → page cache → application buffer; next time no disk access |
| **Write** | `write()` modifies the cached page and marks it dirty; it reaches disk seconds later, unless you `fsync()` |

```text
$ free -m
               total   used   free  shared  buff/cache  available
Mem:           15890   6120    212     150        9558       9310
```

Read **available** (including droppable page cache), not **free**: this machine still has about 9 GB.

PostgreSQL and Kafka lean on the page cache; that's why you shouldn't give a Kafka broker's JVM a huge heap.

:::pitfall[The page cache counts toward a container's memory]{level=senior}
A service writing large files sees `container_memory_usage_bytes` near the limit while the heap is flat, which looks like a leak. Alert on the **working set** (`container_memory_working_set_bytes` = usage minus inactive file), the number the kubelet uses for evictions. Dirty pages and `tmpfs` (`emptyDir` with `medium: Memory`) can't be dropped and can still cause OOMKilled.
:::

**mmap** maps a file into the address space: reading a byte array is reading the page cache, no `read` syscall, no copy. Java has `FileChannel.map()` returning a `MappedByteBuffer`.

::::deep[mmap in Kafka and Lucene, and the price you pay]
Kafka mmaps its index files; Lucene (Elasticsearch, OpenSearch) mmaps its segments, which is why Elasticsearch requires `vm.max_map_count` of at least 262144.

The price: an I/O error on an mmap'd region shows up as `SIGBUS` rather than an `IOException`, and a page evicted from the cache causes a major fault right in the thread serving a request.
::::

::::deep[The page cache in a cgroup, and Kafka]
| System | How it uses the page cache |
| --- | --- |
| **PostgreSQL** | `shared_buffers` about 25% of RAM, the rest left to the OS (`effective_cache_size` tells the planner) |
| **Kafka** | Appends the log sequentially into the page cache, consumers that keep up read it back from there ([Why Kafka is fast and durable](/en/posts/kafka-vi-sao-nhanh-va-ben)) |

- In a cgroup, page cache read or written by the container's processes is charged to the container; the kernel reclaims clean page cache before an OOM kill.
- Kafka barely touches the disk when consumers keep up; RAM left to the page cache is worth more than broker heap.
::::

## 5. CPU caches and the memory model

**Key idea:** RAM is about 100× slower than L1, so each core keeps copies per cache line; the Java Memory Model defines when another thread is guaranteed to see a write.

Per-core L1 and L2, shared L3. A **cache line** is 64 bytes on x86 and most ARM servers: a sequential array scan loads 8 `long` elements at once, while a scattered `LinkedList` misses at every step. **Cache coherence** keeps copies consistent per line.

::::deep[Latency of each memory level, cache coherence and store buffers]
| Level | Typical size | Approx. latency |
|---|---|---|
| Registers | a few dozen values | under 1 ns |
| L1 (per core) | 32–128 KB | ~1 ns |
| L2 (per core or core cluster) | 256 KB – a few MB | ~3–5 ns |
| L3 (shared) | a few MB – tens of MB | ~10–20 ns |
| RAM | GB | ~80–100 ns |
| Random 4 KB read from NVMe SSD | | ~20–100 µs |

When several cores hold copies of the same cache line, they can see different values. The coherence protocol (MESI and its variants) handles this: before a core writes to a line, the copies in other cores are invalidated.

But to run fast, each core also has a **store buffer** (a queue of writes not yet in the cache), and both the CPU and the JIT may reorder instructions. So a thread may not yet see a value another thread just wrote.
::::

**Java Memory Model**: `volatile`, `synchronized`, `final` and `java.util.concurrent` insert memory barriers (no reordering across them) to create happens-before edges ([race conditions, volatile and deadlock](/en/posts/race-condition-volatile-deadlock)).

::::deep[The memory model at the hardware level]
- At the hardware level, the "memory model" is about the cache levels between the CPU and RAM.
- Sequential scans are also fast because the prefetcher predicts the next step.
- Apple M chips report 128-byte cache lines.
::::

### False sharing

**Key idea:** two threads writing different variables on one cache line keep invalidating each other, as slow as fighting over one variable.

The fix: pad them onto different lines, or use `@Contended`.

::::deep[LongAdder and @Contended in the JDK]
It's like two people writing different sentences on the same sheet of paper: every time one writes, the other has to hand the sheet over.

:::til[`LongAdder` avoids false sharing with `@Contended`]{level=senior}
`LongAdder` splits a counter into several cells (`Cell`); each thread adds to its own cell, and reading sums them all. The `Cell` class is annotated `@jdk.internal.vm.annotation.Contended`, so the JVM pads it (128 bytes by default) to keep cells off a shared cache line.

Application code can use the annotation too, but needs `--add-exports java.base/jdk.internal.vm.annotation=ALL-UNNAMED` and `-XX:-RestrictContended`. In practice, using `LongAdder` instead of `AtomicLong` for a metric counter written by many threads is usually enough.
:::
::::


## Exercises

### Exercise 1: Sizing the memory limit for a Spring Boot service

**Task.** A Spring Boot service (Tomcat, Hibernate, a Kafka client) under real load: ~400 MB of live heap after a full GC, 160 MB of metaspace, ~250 threads, ~100 MB of direct memory from the Kafka client and WebClient's Netty. Choose `-Xmx` and the memory limit, and explain.

::::deep[Solution to Exercise 1: add up each part, get a 2 GiB limit]
| Part | Estimate | Reason |
|---|---|---|
| Heap | 1,024 MB | about 2.5× live data so GC doesn't run constantly |
| Metaspace | 160 MB | measured |
| Code cache | 80 MB | usually 50–100 MB once warm |
| Thread stacks | 125 MB | 250 threads × about 0.5 MB committed |
| Direct buffers | 100 MB | measured, capped with `-XX:MaxDirectMemorySize=128m` |
| GC structures (G1) | 60 MB | a few percent of the heap |
| malloc, native libraries, other | 100 MB | headroom for glibc arenas, zip, SSL |
| **Total** | **about 1.65 GB** | |

Add about 20%: limit **2 GiB**, `-Xmx1g` (or `MaxRAMPercentage=50`), request equal to limit. Verify with a load test, comparing NMT with the pod's working set. If the working set keeps growing while the heap is flat, suspect an off-heap leak (direct buffers, a growing thread count, glibc arenas; try `MALLOC_ARENA_MAX=2`). Off-heap leaks often show up only after hours, which is what a soak test is for ([Performance testing](/en/posts/performance-test-load-stress-soak)).
::::

### Exercise 2: Measuring false sharing

**Task.** Two threads, each incrementing its own `volatile long` 200 million times. Compare adjacent variables with 56 bytes of padding between them. (Apple M4: padding is about 3× faster; a 2-vCPU VM shows almost no difference.)

::::deep[Solution to Exercise 2: code, numbers on an Apple M4 and a 2-vCPU VM]
```java
public class FalseSharing {
    static final long ITER = 200_000_000L;

    static final class Packed {          // a and b side by side: same cache line
        volatile long a;
        volatile long b;
    }

    static final class Padded {          // 7 longs (56 bytes) push b to another line
        volatile long a;
        long p1, p2, p3, p4, p5, p6, p7;
        volatile long b;
    }

    public static void main(String[] args) throws Exception {
        for (int round = 0; round < 5; round++) {
            Packed packed = new Packed();
            long t1 = run(() -> { for (long i = 0; i < ITER; i++) packed.a++; },
                          () -> { for (long i = 0; i < ITER; i++) packed.b++; });
            Padded padded = new Padded();
            long t2 = run(() -> { for (long i = 0; i < ITER; i++) padded.a++; },
                          () -> { for (long i = 0; i < ITER; i++) padded.b++; });
            System.out.printf("round %d: same line %5d ms | padded %5d ms%n", round, t1, t2);
        }
    }

    static long run(Runnable r1, Runnable r2) throws InterruptedException {
        Thread a = new Thread(r1), b = new Thread(r2);
        long t0 = System.nanoTime();
        a.start(); b.start(); a.join(); b.join();
        return (System.nanoTime() - t0) / 1_000_000;
    }
}
```

**Results** (JDK 21):

```text
# macOS, Apple M4, 10 cores
round 0: same line  1232 ms | padded   367 ms
round 4: same line  1048 ms | padded   366 ms

# Linux container on a 2-vCPU VM
round 0: same line   928 ms | padded  1056 ms
round 2: same line   753 ms | padded   696 ms
round 4: same line   716 ms | padded   728 ms
```

**Explanation.**

- Real hardware: padding is about 3× faster because the two cores no longer fight over one cache line.
- 2-vCPU VM: almost no difference. Most likely the two vCPUs aren't pinned to separate physical cores, or the hypervisor interleaves them on the same core, so there are never two real cores writing at once.
- Caveats: the JVM may reorder fields, so field padding isn't guaranteed (`@Contended` is the official way). The Apple M4 reports a 128-byte cache line, so only 128 bytes of padding is certain. This is a hand-rolled benchmark without JMH; trust only the order of magnitude.
- Lesson: false sharing only matters for variables **written** very often by many threads (counters, queue indexes); ordinary business code doesn't need to care.
::::

## Remember

- [ ] The MMU translates through page tables, the TLB caches translations; minor faults skip the disk, major faults don't.
- [ ] A big VSZ is harmless; reclaim order: page cache → swap → OOM killer.
- [ ] `OutOfMemoryError` gives a heap dump; `OOMKilled` (exit 137) doesn't.
- [ ] No swap for a JVM: GC touching swapped pages pauses for seconds.
- [ ] Memory limit = heap + metaspace + code cache + stacks + direct + GC + malloc, plus 20–30%.
- [ ] False sharing: hot writes on one cache line; coherence doesn't replace `volatile`.

## Useful phrases for interviews

- "Virtual size is just reserved address space; what the container limit cares about is RSS, or the working set."
- "The heap is only one slice of a JVM's footprint; metaspace, thread stacks and direct buffers add a few hundred megabytes."
- "Exit code 137 with no stack trace tells me the kernel killed the process, not the JVM."
- "I'd rather leave RAM to the page cache than give a Kafka broker a huge heap."
- "I alert on the working set, because usage includes page cache the kernel can drop."
- "Swap and garbage collection don't mix: a full GC touching swapped-out pages turns a pause into seconds."
- "Coherence works per cache line, so two hot counters next to each other can slow each other down."
- "The Java Memory Model is what turns hardware coherence into guarantees I can reason about."
