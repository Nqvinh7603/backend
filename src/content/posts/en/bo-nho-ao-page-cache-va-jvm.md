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

> **Operating systems for backend engineers** series: [1. Kernel, processes and threads](/en/posts/he-dieu-hanh-kernel-process-thread) · **2. Virtual memory and the page cache** · [3. I/O models and epoll](/en/posts/io-model-epoll-va-file-descriptor) · [4. File systems and the shell](/en/posts/linux-file-system-va-shell)

Three familiar situations: a Java pod gets `OOMKilled` while its heap is only half full; `free -m` shows 200 MB "free" and nobody cares; two threads incrementing two unrelated variables run three times slower than when the variables are moved apart. All three come from how the OS and the CPU manage memory.

Part 2 goes from virtual memory through swap and the OOM killer to the JVM in containers, the page cache, and CPU caches. Read [part 1](/en/posts/he-dieu-hanh-kernel-process-thread) (processes, kernel mode) first.

## 1. Virtual memory

If programs used physical addresses directly, process A writes `x = 1` at `0x2000`, process B writes `x = 2` at the same spot, and A reads back B's value. The fix is **virtual memory**: every process sees its own **virtual address space**, as if it had the whole memory to itself. Code uses virtual addresses; the **MMU** (memory management unit, inside the CPU) translates them to physical addresses on every access, using a **page table** the kernel maintains per process.

Memory is split into **pages**, usually 4 KB. The page table maps virtual pages to physical frames. The same virtual address `0x2000` in A and B points to two different frames:

```mermaid
flowchart LR
  A[Process A: virtual 0x2000] --> PTA[Page table of A]
  B[Process B: virtual 0x2000] --> PTB[Page table of B]
  PTA --> F7[Physical frame 7]
  PTB --> F3[Physical frame 3]
```

Each page table entry also carries attribute bits: is the page in RAM (present), writable, accessible from user mode, executable (NX). That lets the kernel block writes to code, execution from data pages, and user-mode reads of kernel memory.

On x86-64 the page table has 4 levels (5 on newer CPUs), so a translation can cost up to 4 memory reads. To avoid that, the CPU has a **TLB** (translation lookaside buffer), a small cache (tens to a few thousand entries) of recent translations. With 4 KB pages, 64 TLB entries cover only 256 KB; random access over an 8 GB heap misses the TLB constantly. **Huge pages** (2 MB or 1 GB) cut the number of entries needed by 512×.

:::tradeoff[Transparent huge pages: on for the JVM, off for Redis and many databases]{level=senior}
Linux has **THP** (transparent huge pages): the kernel merges contiguous 4 KB pages into 2 MB pages on its own. For a large JVM heap, huge pages reduce TLB misses and can be worth a few percent to over ten percent on memory-heavy workloads; enable them just for the JVM with `-XX:+UseTransparentHugePages` (with THP in `madvise` mode). Redis, MongoDB and many databases, on the other hand, recommend turning THP **off**: background compaction causes unpredictable stalls, and with copy-on-write after `fork()` every write copies 2 MB instead of 4 KB. The safe default on a shared server is `madvise`: only processes that ask get huge pages.
:::

### Page faults

Virtual memory is handed out **lazily**: `malloc` or `mmap` of 1 GB only reserves address space. The first touch of a page with no frame makes the MMU raise a **page fault**; the kernel assigns a frame and resumes the program.

- **Minor fault**: no disk needed (a fresh frame, or the page is already in the page cache). Costs microseconds.
- **Major fault**: must read from disk (the page was swapped out, or a mmap'd file is read for the first time). Costs tens of µs (NVMe) to milliseconds (HDD).

Measure with `ps -o min_flt,maj_flt -p <pid>` or `pidstat -r`. A steady stream of major faults on a service means it's short on RAM.

:::til[`-XX:+AlwaysPreTouch` pays the heap's page faults up front]{level=senior}
The heap only becomes real RAM when it's first touched, so the first minutes after startup can show higher latency from page faults. `-XX:+AlwaysPreTouch` makes the JVM touch the whole heap at startup: startup gets slower (a few seconds for tens of GB), but RSS equals the heap from the start, there are no page faults while serving, and if the container doesn't have enough RAM it dies at startup instead of in the middle of peak traffic.
:::

## 2. Needing more than RAM: overcommit, swap and the OOM killer

The slide says "virtual memory = physical memory + swap". That's misleading.

:::pitfall[Virtual memory is not "RAM plus swap"]{level=mid}
The virtual address space is an independent concept: on x86-64 every process gets up to 128 TB of virtual addresses, far more than RAM plus swap. A JVM with `-Xmx1g` often has a VSZ (virtual size) of several GB because it reserves room for the heap, metaspace, the code cache and every thread's stack, while its RSS (memory actually in use) is a few hundred MB. What RAM plus swap really limits is memory that has been **touched and can't be dropped**. Virtual pages can be backed by RAM, by swap, or by the file itself on disk (program code, mmap'd files). So don't panic over a large VSZ; watch RSS, and in containers the working set.
:::

Linux allows **overcommit**: processes can ask for more than RAM plus swap in total, because most requested memory is never touched (`vm.overcommit_memory`: 0 is a heuristic and the default, 1 always says yes, 2 is strict). When RAM really runs short, the kernel **reclaims** roughly in this order:

1. Drop clean **page cache** pages (they can be re-read from disk) and write dirty ones back.
2. Push **anonymous** pages (heap, stacks, no file behind them) out to **swap**, if any. `vm.swappiness` (default 60) balances these two.
3. If that's still not enough, the **OOM killer** picks a process (highest `oom_score`, roughly the biggest RAM user) and kills it with SIGKILL.

:::pitfall[Swap and a garbage collector are the worst possible pair]{level=senior}
Swap suits rarely used data: the pages of a daemon that sleeps all day. A JVM heap is the opposite: every GC cycle (especially a full GC or a marking phase) walks most of the heap. If part of the heap has been swapped out, GC triggers thousands of major faults, a 50 ms pause becomes several seconds, and the service looks hung without actually dying. That's why servers running JVMs usually disable swap or set `vm.swappiness` very low, and Kubernetes runs nodes without swap by default. If you want headroom, keep it in RAM and size the heap correctly; don't count on swap.
:::

In a container the memory limit is the cgroup's `memory.max` (Kubernetes `resources.limits.memory`). Going over it runs the OOM killer **inside that cgroup**: the process is killed, the pod shows `OOMKilled` and exit code 137.

| | `java.lang.OutOfMemoryError: Java heap space` | Container `OOMKilled` (exit 137) |
|---|---|---|
| Who detects it | the JVM: heap full after GC | the kernel: cgroup RSS over `memory.max` |
| Stack trace, heap dump | yes (`-XX:+HeapDumpOnOutOfMemoryError`) | no: SIGKILL, the JVM can't react |
| Usual cause | a heap leak, `-Xmx` too small | heap plus off-heap memory over the limit |
| How to fix | analyze the heap dump | shrink the heap relative to the limit, measure with NMT |

## 3. The JVM in a container: the heap is only one part

A JVM's RSS has many parts, and the heap is just one:

- **Heap** (`-Xmx`).
- **Metaspace**: class metadata. A big Spring Boot app can use 100–200 MB.
- **Code cache**: JIT-compiled code, up to 240 MB by default.
- **Thread stacks**: each thread reserves 1 MB of virtual memory and usually touches a few hundred KB.
- **Direct buffers** (`ByteBuffer.allocateDirect`, Netty, the Kafka client) and mmap'd regions.
- **GC data structures** (G1's remembered sets and card table: a few percent of the heap) and `malloc` memory (glibc arenas, native libraries).

By default a container-aware JVM takes **25%** of the memory limit as its maximum heap (`MaxRAMPercentage=25`). Checked in a `-m 512m` container (JDK 21):

```text
$ java -XX:+PrintFlagsFinal -version | grep MaxHeapSize
   size_t MaxHeapSize = 134217728       # 128 MB = 25% of 512 MB
$ java -XX:MaxRAMPercentage=75 -XX:+PrintFlagsFinal -version | grep MaxHeapSize
   size_t MaxHeapSize = 402653184       # 384 MB
```

To see what's outside the heap, turn on **Native Memory Tracking**. The test program below has a 128 MB max heap, allocates 64 MB of direct buffers and starts 200 sleeping threads. Results in a `-m 512m` container:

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

The heap has committed only 8 MB, yet RSS is already 152 MB. "Other" at 64 MB is the direct buffers; 213 threads **reserve** 425 MB but **commit** only 22 MB. The nearly 2 GB reserved has nothing to do with the memory limit; what matters is committed memory and RSS.

:::tradeoff[What fraction of the memory limit should the heap get]{level=senior}
- **The default 25%** is safe but wasteful: a 2 GB pod gets a 512 MB heap and most of the RAM sits idle.
- **`MaxRAMPercentage=75`** is a popular choice for ordinary web services: the remaining 25% covers metaspace, the code cache, a few hundred threads and the GC. It's not enough when the app uses lots of direct memory (Netty, gRPC, Kafka clients with big batches) or a very large number of threads.
- **A fixed `-Xmx`** (say `-Xmx1g` with a 1.5 GB limit) is clearer once you've measured, but you have to change two places whenever the limit changes.
The right approach is to measure: run real load, look at RSS or the working set and at NMT, then set the limit to the measured total plus 20–30%. Add `-XX:+ExitOnOutOfMemoryError` so the JVM dies and gets restarted instead of limping on after an OOM, and cap direct memory with `-XX:MaxDirectMemorySize` if the app uses a lot of it.
:::

## 4. The page cache and mmap

When you read a file, the kernel doesn't hand data straight from disk to the application: it reads it into the **page cache** (RAM pages holding file contents) and then copies it into the application's buffer. The next read of the same page needs no disk access. On write, `write()` only modifies the page in the page cache and marks it dirty; the kernel writes it to disk later (within seconds), unless the application calls `fsync()`.

So "free" RAM on Linux is almost always in use by the page cache, and that's a good thing:

```text
$ free -m
               total   used   free  shared  buff/cache  available
Mem:           15890   6120    212     150        9558       9310
```

The column to read is **available** (an estimate of what can be allocated, including droppable page cache), not **free**. This machine still has about 9 GB to give.

Storage systems lean heavily on the page cache. **PostgreSQL** sets `shared_buffers` to about 25% of RAM and leaves the rest to the OS page cache (`effective_cache_size` tells the planner about it). **Kafka** writes its log sequentially into the page cache and lets consumers read it back from there, barely touching the disk when consumers keep up (see [Why Kafka is fast and durable](/en/posts/kafka-vi-sao-nhanh-va-ben)). Consequence: don't give a Kafka broker's JVM a huge heap; RAM left to the page cache is worth more.

:::pitfall[The page cache counts toward a container's memory]{level=senior}
In a cgroup, page cache pages read or written by the container's processes are charged to the container. A service that writes logs or large files sees `container_memory_usage_bytes` creep up toward the limit while the heap is flat, and people assume a leak. The kernel reclaims clean page cache before it OOM-kills, so the right number to alert on is the **working set** (`container_memory_working_set_bytes` = usage minus inactive file pages), which is also what the kubelet uses for eviction. The scarier exceptions: dirty pages not yet written back and `tmpfs` (`emptyDir` with `medium: Memory`) can't be dropped and can push a container into OOMKilled.
:::

**mmap** maps a file directly into the process's address space: reading a byte array in memory is reading the file's page cache, with no `read` syscall and no copy. Java exposes it as `FileChannel.map()`, returning a `MappedByteBuffer`. Kafka mmaps its index files; Lucene (Elasticsearch, OpenSearch) mmaps its segments, which is why Elasticsearch requires `vm.max_map_count` of at least 262144. The trade-off: I/O errors on a mapped region surface as `SIGBUS` instead of an `IOException`, and a page evicted from the cache causes a major fault right inside the thread serving a request.

## 5. CPU caches and the memory model

The slide on the "memory model" is about the cache levels between the CPU and RAM:

| Level | Typical size | Approximate latency |
|---|---|---|
| Registers | a few dozen values | under 1 ns |
| L1 (per core) | 32–128 KB | ~1 ns |
| L2 (per core or per cluster) | 256 KB – a few MB | ~3–5 ns |
| L3 (shared) | a few MB – tens of MB | ~10–20 ns |
| RAM | GBs | ~80–100 ns |
| Random 4 KB read from an NVMe SSD | | ~20–100 µs |

From L1 to RAM is about 100× slower. The CPU doesn't fetch single bytes; it fetches **cache lines**: 64 bytes on x86 and most ARM servers (Apple M chips report 128 bytes). That's why walking an array sequentially is fast (one fetch brings in 8 `long`s, and the prefetcher predicts the next step), while walking a `LinkedList` or a scattered object graph is a cache miss per step.

When several cores hold copies of the same cache line, they can see different values (as the slide says). Hardware keeps them consistent with a **cache coherence** protocol (MESI and its variants): before a core writes to a line, copies in other cores are invalidated. But to go fast, each core also has a **store buffer**, and both the CPU and the JIT may reorder instructions, so one thread may not yet see what another thread just wrote. The **Java Memory Model** exists to define when one thread's write is guaranteed to be visible to another: `volatile`, `synchronized`, `final` and the `java.util.concurrent` classes insert memory barriers in the right places to create happens-before relationships (see [race conditions, volatile and deadlock](/en/posts/race-condition-volatile-deadlock)).

### False sharing

Coherence works per cache line, not per variable. Two threads writing two different variables that share a line keep invalidating each other's copy, as if they were fighting over one shared variable. That's **false sharing**. The fix: put the variables on different lines with padding, or use `@Contended`.

:::til[`LongAdder` avoids false sharing with `@Contended`]{level=senior}
`LongAdder` splits a counter into several cells; each thread adds to a different cell, and reading sums them all. To keep the cells off a shared cache line, the JDK's `Cell` class is annotated with `@jdk.internal.vm.annotation.Contended`, which makes the JVM pad it (128 bytes by default). Application code can use the annotation too, but only with `--add-exports java.base/jdk.internal.vm.annotation=ALL-UNNAMED` and `-XX:-RestrictContended`. In practice, using `LongAdder` instead of `AtomicLong` for metrics counters written by many threads is usually enough.
:::

## Exercises

### Exercise 1: Sizing the memory limit for a Spring Boot service

**Task.** A Spring Boot service (Tomcat, Hibernate, a Kafka client) under real load shows: about 400 MB of live heap data after a full GC; 160 MB of metaspace; about 250 threads; around 100 MB of direct memory used by the Kafka client and WebClient's Netty. Choose `-Xmx` and the container memory limit, and explain.

**Solution.**

| Part | Estimate | Why |
|---|---|---|
| Heap | 1,024 MB | about 2.5× the live data so GC doesn't run constantly |
| Metaspace | 160 MB | measured |
| Code cache | 80 MB | typically 50–100 MB once warm |
| Thread stacks | 125 MB | 250 threads × about 0.5 MB committed |
| Direct buffers | 100 MB | measured, capped with `-XX:MaxDirectMemorySize=128m` |
| GC structures (G1) | 60 MB | a few percent of the heap |
| malloc, native libraries, other | 100 MB | headroom for glibc arenas, zip, SSL |
| **Total** | **about 1.65 GB** | |

Add about 20%: a **2 GiB** limit, `-Xmx1g` (or `MaxRAMPercentage=50`), and a request equal to the limit. Verify with a load test, comparing NMT with the pod's working set. If the working set keeps growing while the heap is flat, suspect an off-heap leak (direct buffers, a growing thread count, glibc arenas; try `MALLOC_ARENA_MAX=2`).

### Exercise 2: Measuring false sharing

**Task.** Write a program where two threads each increment their own `volatile long` 200 million times. Compare the variables sitting next to each other with 56 bytes of padding between them.

```java
public class FalseSharing {
    static final long ITER = 200_000_000L;

    static final class Packed {          // a and b side by side: same cache line
        volatile long a;
        volatile long b;
    }

    static final class Padded {          // 7 longs (56 bytes) push b onto another line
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

**Explanation.** On real hardware, padding is about 3× faster: the two cores stop fighting over one cache line. On the 2-vCPU VM there's almost no difference; most likely the two vCPUs aren't pinned to separate physical cores, or the hypervisor time-slices them on the same core, so there are never two real cores writing at once. Caveats: the JVM is allowed to reorder fields, so padding with plain fields isn't guaranteed (`@Contended` is the supported way); Apple M4 reports 128-byte cache lines, so 128 bytes of padding is the safe choice; and this is a hand-rolled benchmark without JMH, so trust only the order of magnitude. Takeaway: false sharing only matters for variables that many threads **write** very frequently (counters, queue indices), not for ordinary business code.

## Interview questions

### Junior

:::interview[What is virtual memory and what problem does it solve?]{level=junior}
Every process sees its own virtual address space; the MMU in the CPU translates virtual addresses to physical ones through page tables managed by the kernel. It stops processes from overwriting each other's memory, allows per-page read/write/execute permissions, and enables lazy allocation, shared pages (libraries, copy-on-write) and mapping files into memory.
:::

:::interview[`free` on Linux shows very little free memory. Should you worry?]{level=junior}
Usually not: Linux uses idle RAM as page cache and drops it when processes need memory. Read the `available` column, not `free`. Worry only when `available` is low, swap-in/out is constant (`si`, `so` in `vmstat`) or major faults are rising.
:::

:::interview[What is a page fault? How do minor and major faults differ?]{level=junior}
A page fault happens when a process touches a virtual page that has no physical frame or isn't allowed. A minor fault is resolved without disk (a fresh page, or the page is already in the page cache) and costs microseconds. A major fault needs a disk read (a swapped-out page, an unloaded mmap'd file) and costs tens of µs to ms. Constant major faults mean the machine is short on RAM.
:::

### Mid

:::interview[Why is a JVM's RSS larger than `-Xmx`?]{level=mid}
The heap is only one part. The JVM also has metaspace, the code cache, a stack per thread, direct buffers and mmap'd regions, GC data structures, and `malloc` memory from native libraries. A Spring Boot service typically has 300–600 MB outside the heap. Measure it with `-XX:NativeMemoryTracking=summary` and `jcmd <pid> VM.native_memory summary`.
:::

:::interview[How is an `OutOfMemoryError` different from a pod being `OOMKilled`?]{level=mid}
`OutOfMemoryError: Java heap space` is the JVM reporting a full heap after GC; you get a stack trace and possibly a heap dump. `OOMKilled` (exit 137) is the kernel killing the process because the cgroup's RSS exceeded the memory limit; the JVM gets SIGKILL, so there's no log or dump. The first is fixed by finding a heap leak; the second by shrinking the heap relative to the limit or finding what's growing off-heap.
:::

:::interview[Why shouldn't a JVM use swap?]{level=mid}
GC walks most of the heap; if part of it lives in swap, every GC cycle causes a burst of major faults and pauses of tens of ms turn into seconds. Disable swap or set `vm.swappiness` very low, and size the heap so the whole process fits in RAM.
:::

:::interview[Why don't PostgreSQL and Kafka use all the RAM for their own caches?]{level=mid}
Because they rely on the OS page cache. PostgreSQL sets `shared_buffers` to about 25% of RAM and leaves the rest to the page cache; Kafka reads and writes its log through the page cache and sends data to consumers with zero-copy from it. The page cache survives process restarts, puts no pressure on a GC, and the kernel manages eviction.
:::

### Senior

:::interview[How do you size the memory limit for a Java service on Kubernetes?]{level=senior}
Measure, don't guess. Run real load, use the live data after a full GC to choose the heap (about 2–3×), measure off-heap with NMT (metaspace, code cache, threads, direct buffers, GC), add it up and add 20–30%. Set `-Xmx` or `MaxRAMPercentage` accordingly, cap `MaxDirectMemorySize`, enable `ExitOnOutOfMemoryError`, and set the request equal to the limit. Monitor the working set, not usage (usage includes page cache).
:::

:::interview[What is false sharing, and when should you care?]{level=senior}
Cache coherence works per cache line (64 bytes, or 128 on some ARM chips). Two threads writing different variables on the same line keep invalidating each other's copy, which is as slow as real contention; in my test on an Apple M4 it was about 3× slower. It only matters for variables written very often by many threads (counters, ring buffer cursors). Fixes: padding, `@Contended`, or just `LongAdder`.
:::

:::interview[CPU cache coherence keeps caches consistent, so why does Java still need `volatile`?]{level=senior}
Coherence only makes cores agree on a cache line once the value has reached the cache. Before that the value can sit in a core's store buffer or a register, or be reordered by the JIT or the CPU. `volatile` and the other synchronization tools insert memory barriers and stop the JIT from optimizing reads away, creating the happens-before edges the Java Memory Model defines, so the code is correct on every CPU architecture, including ARM with its weaker memory model.
:::

## Useful phrases for interviews

- "Virtual size is just reserved address space; what the container limit cares about is RSS, or the working set."
- "The heap is only one slice of a JVM's footprint; metaspace, thread stacks and direct buffers add a few hundred megabytes."
- "Exit code 137 with no stack trace tells me the kernel killed the process, not the JVM."
- "I'd rather leave RAM to the page cache than give a Kafka broker a huge heap."
- "I alert on the working set, because usage includes page cache the kernel can drop."
- "Swap and garbage collection don't mix: a full GC touching swapped-out pages turns a pause into seconds."
- "Coherence works per cache line, so two hot counters next to each other can slow each other down."
- "The Java Memory Model is what turns hardware coherence into guarantees I can reason about."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
