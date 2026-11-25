---
title: "Operating systems for backend engineers: kernel, system calls, processes and threads"
description: "The kernel and system calls, user mode and kernel mode, processes, threads and the PCB, context switches, the Linux scheduler, and how they show up in the JVM and in containers: 1:1 threads, virtual threads, CPU quotas, PID 1 and SIGTERM."
date: 2026-11-18
area: concurrency
level: mid
kind: concept
series: backend-advanced
tags: [kernel, system-call, process, context-switch, linux-scheduler, cgroups]
---

> **Operating systems for backend engineers** series: **1. Kernel, processes and threads** · [2. Virtual memory and the page cache](/en/posts/bo-nho-ao-page-cache-va-jvm) · [3. I/O models and epoll](/en/posts/io-model-epoll-va-file-descriptor)

The OS shows up during incidents: load average 40 with idle CPUs, `unable to create native thread` with plenty of heap, a pod throttled at low CPU usage, requests cut on every deploy. This post connects the kernel, processes, threads and the scheduler to the JVM and containers; read [Threads in Java](/en/posts/thread-va-concurrency-co-ban) first.

:::summary
- A system call is a **trap**, not a hardware interrupt; ~100 ns to a few µs, and the harm is calling too often.
- To Linux a thread is just a task (`task_struct`) sharing page tables; Java platform threads are 1:1, virtual threads M:N.
- A context switch costs 1–5 µs directly, often more indirectly (cold caches, TLB).
- Linux load average also counts tasks waiting on disk (`D`), so high load isn't necessarily a CPU shortage.
- A CPU limit is a quota per 100 ms period: low average usage can still be throttled and raise p99.
- Trap #1: a shell-form `ENTRYPOINT` makes `sh` PID 1, so Java never gets SIGTERM.

**Picture it:** the kernel is a building's front desk: guests (applications) must go through the desk (system calls), and the desk decides who uses the meeting room (CPU) and for how long.
:::

::::sheet
### What the kernel does
The **kernel** is the OS core, running with the highest privilege and the only part that touches hardware directly. Apps ask it for help via **system calls**.

- Abstraction: apps call `read(fd, buf, n)`, drivers handle hardware
- Protection: a buggy app only kills itself
- Sharing: hundreds of processes share a few cores
- Linux is monolithic: scheduler, network, drivers all in kernel

### System calls
Apps run in **user mode**, where the CPU refuses privileged instructions. A system call is a **trap** (a deliberate switch to kernel mode), not a hardware interrupt; each costs ~100 ns to a few µs.

```mermaid
sequenceDiagram
  participant App as Application
  participant Libc as glibc
  participant K as Kernel
  App->>Libc: read(fd, buf, 4096)
  Libc->>K: syscall instruction
  K-->>Libc: sysret, byte count
  Libc-->>App: result or errno
```

### Processes and threads
A process has its own memory; threads run inside it and share that memory. To Linux both are a **`task_struct`**; Java platform threads map **1:1** to OS threads.

| | Process | Thread |
| --- | --- | --- |
| Address space | Own | Shared |
| One crashes | The other is fine | Can kill the whole process |
| Context switch | Swaps page tables, loses TLB | Keeps page tables |

### Context switches and load average
Switching threads costs **1–5 µs** directly, plus cold caches. Linux **load average** also counts tasks waiting on disk (`D`), so high load doesn't always mean CPU shortage.

```bash
vmstat 1                  # cs: switches/s, r: waiting
pidstat -w -t -p <pid> 1  # voluntary and involuntary
top -H -p <pid>           # %CPU per Java thread
```

### CPU quota in containers
A CPU limit is a **quota per 100 ms period**: `limits.cpu: 1` gives the whole container 100 ms of CPU each period. A parallel GC burst uses it up early and the pod is **throttled** until the next period.

```mermaid
flowchart TD
  A["limits.cpu: 1 → cpu.max 100000 100000"] --> B["8 threads run in parallel"]
  B --> C["100 ms quota gone after 12.5 ms"]
  C --> D["Frozen until the next period"]
  D --> E["p99 rises at 40% average usage"]
```

### Signals and PID 1
Stopping a pod: Kubernetes sends **SIGTERM** to PID 1, waits 30 seconds, then **SIGKILL**. A shell-form `ENTRYPOINT` makes `sh` PID 1, and it doesn't forward signals.

- Exec form: `["java", "-jar", "app.jar"]`
- Or `exec java $JAVA_OPTS -jar app.jar`
- Exit 143: died from SIGTERM; 137: SIGKILL
- Need a real init: `tini`

### Remember
- A system call is a trap; the harm is calling too often, so buffer.
- Virtual threads are M:N over a few carrier threads.
- CPU-bound pools sized to cores, I/O pools larger.
- The JVM derives `availableProcessors()` from the cgroup quota.
### Interview points
- Is a system call an interrupt? → No, a trap via the `syscall` instruction.
- Load 40 on 8 cores, CPU idle? → Usually disk: `D` tasks are counted.
- Pod at 40% CPU still slow? → Throttled per 100 ms period, check `cpu.stat`.
### Common mistakes
- Raising `-Xmx` for `unable to create native thread`.
- Unbuffered `FileInputStream.read()` per byte: one syscall per byte.
- Shell-form `ENTRYPOINT`: Java misses SIGTERM, no graceful shutdown.
::::

## 1. The operating system and the kernel

**Key idea:** the kernel runs with the highest privilege and is the only part that touches hardware directly; applications ask it through system calls.

```mermaid
flowchart TB
  A[Applications: JVM, PostgreSQL, Nginx] -->|system call| K[Kernel]
  K --> C[CPU]
  K --> M[Memory]
  K --> D[Disks, network cards]
```

| Why a layer in between | Example |
| --- | --- |
| **Abstraction** | Apps call `read(fd, buf, n)`, drivers handle each kind of hardware |
| **Protection** | Can't write another process's memory; a buggy app dies alone |
| **Sharing** | Hundreds of processes share a few cores |

::::deep[The operating system and the kernel's four jobs]
An **operating system** manages hardware resources (CPU, RAM, disks, network cards) and offers common services to programs. The kernel always stays in memory and does four jobs: managing processes/threads, managing memory, managing devices, and providing **system calls**. Applications run with low privilege; the kernel shares out CPU time and memory.
::::

## 2. User mode, kernel mode and system calls

**Key idea:** in user mode the CPU refuses privileged instructions; reading a file or sending a packet goes through a system call into kernel mode and back.

On x86-64 the kernel runs in ring 0 (**kernel mode**) and applications in ring 3 (**user mode**).

```mermaid
sequenceDiagram
  participant App as Application
  participant Libc as glibc
  participant K as Kernel
  App->>Libc: read(fd, buf, 4096)
  Libc->>K: syscall instruction, number in a register
  Note over K: check permissions, then run read
  K-->>Libc: sysret with the byte count
  Libc-->>App: result or errno
```

:::pitfall[A system call is not a hardware interrupt]{level=mid}
Only old 32-bit Linux used `int 0x80` (a software interrupt). On x86-64, glibc uses the `syscall` instruction, which jumps straight into the kernel: a **trap**, unlike an **interrupt** sent by hardware (a packet arriving, a timer ending a time slice).
:::

Each system call costs ~100 ns to a few µs; the harm is calling **too many times**: `FileInputStream.read()` byte by byte is one syscall per byte, and wrapping it in `BufferedInputStream` (8 KB) cuts that 8,000-fold. Watch with `strace -c -f -p <pid>` (slows the process a lot) or `perf trace`.

::::deep[Kernel space, interrupts and syscall cost]
- Memory is also split into **kernel space** and **user space**. On Linux the kernel area is mapped into every process, but those pages are marked "kernel mode only" in the page tables ([part 2](/en/posts/bo-nho-ao-page-cache-va-jvm)).
- You often hear "a system call raises an interrupt". On x86-64 the CPU doesn't go through the interrupt table. A trap is a mode switch requested by the program. The `in` column of `vmstat` counts hardware interrupts, not system calls.
- Syscall cost also includes the cache space taken by kernel code.
::::

::::deep[vDSO: reading the clock without entering the kernel]
:::til[`System.nanoTime()` usually never enters the kernel]{level=senior}
`clock_gettime` is called so often that Linux puts it in the **vDSO**: a page of kernel code mapped into every process that reads the time from shared memory without switching to kernel mode. That's why `System.nanoTime()` costs about 20 ns on Linux.

The exception: on some VMs the clocksource doesn't support the vDSO and every clock read becomes a real syscall. Code that reads the clock in tight loops (logging, metrics) can get noticeably slower.
:::
::::

## 3. How Linux is designed

**Key idea:** Linux is a monolithic kernel: the scheduler, file systems, network stack and drivers all run in kernel mode, so I/O tuning means fewer user/kernel round trips.

::::deep[Linux's four design traits, and monolithic vs microkernel vs hybrid]
- **Multitasking**: many tasks take turns on the CPU.
- **SMP**: all CPUs are peers; any of them can run kernel or application code, and they share memory.
- **ELF**: the format for executables and libraries. It stands for **Executable and Linkable Format** (often miswritten as "Executable File Link Format"). `file $(which java)` prints `ELF 64-bit`.
- **Monolithic kernel**: the scheduler, memory manager, file systems, network stack and drivers all run in kernel mode.

:::tradeoff[Monolithic, microkernel and hybrid kernels]{level=mid}
- **Monolithic** (Linux): parts call each other with plain function calls, so it's fast; one buggy driver can take the whole machine down. Loadable modules (`modprobe`) let you load drivers at runtime, but they still run in kernel mode.
- **Microkernel** (QNX, seL4, MINIX): a minimal kernel, with drivers and file systems running in user space. A crashed driver can be restarted; the price is extra IPC and mode switches, so it's slower.
- **Hybrid** (Windows NT, macOS XNU): microkernel-style structure, but many services moved back into kernel mode for speed.

What it means for backend work: the network stack and file systems live in the kernel, so optimizing I/O means crossing the user/kernel boundary less often (batching, zero-copy, epoll), which is what [part 3](/en/posts/io-model-epoll-va-file-descriptor) is about.
:::
::::

## 4. Programs, processes and threads

**Key idea:** a process has its own memory, threads run inside it and share that memory; Java platform threads are real OS threads, so the OS caps their number, not the heap.

A **program** is an executable on disk; a **process** is that program running; a **thread** is a line of execution inside it.

```mermaid
stateDiagram-v2
  [*] --> Created: fork
  Created --> Ready: admit
  Ready --> Running: scheduled
  Running --> Ready: time slice used up
  Running --> Waiting: waits for I/O, lock, sleep
  Waiting --> Ready: woken up
  Running --> Terminated: exit
  Terminated --> [*]
```

::::deep[The PCB, ps states, fork and copy-on-write]
The kernel describes each process with a **PCB** (process control block); on Linux it's `task_struct`: PID, user ID, state, priority, a pointer to the page table, the file descriptor table, resource limits, and the register values saved when the process was stopped (including the **program counter**, the address of the next instruction). You can read most of it in `/proc/<pid>/status`, `limits` and `fd/`.

States in `ps`/`top`:

- `R`: running or waiting for a CPU.
- `S`: sleeping on an event (socket, lock).
- `D`: uninterruptible I/O wait (disk, NFS).
- `Z`: zombie (dead, but the parent hasn't collected the exit code).
- `T`: stopped.

Linux creates processes with `fork()` (clone the current process) followed by `exec()` (replace it with another program). Cloning memory is cheap thanks to **copy-on-write**: parent and child share pages, and a page is copied only when one side writes to it. Redis snapshots (`BGSAVE`) rely on exactly this, which is why memory usage can nearly double during a snapshot under heavy writes.
::::

| | Process | Thread |
|---|---|---|
| Address space | own | shared (each thread has its own registers, stack) |
| One side crashes | the other is fine | can take down the whole process |
| Context switch | swaps page tables, loses TLB | no page-table swap |

:::til[To the Linux kernel, a thread is just another task]{level=mid}
A thread is a `task_struct` created by `clone()` with `CLONE_VM | CLONE_FILES | ...`. `top -H -p <pid>` lists each thread; the TID in hex matches `nid=0x...` in `jstack`.
:::

Java platform threads map **1:1** to OS threads (`pthread_create`, then `clone`): a native stack of 1 MB virtual memory by default on Linux x64 (`-Xss`), scheduled by the kernel (`setPriority` does almost nothing on Linux).

:::pitfall[`unable to create native thread` is not a heap problem]{level=mid}
`pthread_create` failed because of `ulimit -u`, the cgroup's `pids.max`, `kernel.threads-max`, or no virtual memory left for stacks; raising `-Xmx` doesn't help. Count with `ls /proc/<pid>/task | wc -l`, then consolidate into a few bounded pools or use virtual threads.
:::

**Virtual threads** (Java 21) are **M:N**: many virtual threads on a few carrier threads (by default the CPU count); while waiting on I/O the JVM parks the stack on the heap and the kernel does no context switch ([ExecutorService, thread pools and virtual threads](/en/posts/executorservice-va-virtual-thread)).

::::deep[What threads share, native stacks and unbounded thread creation]
- A process has its own address space and open files. The JVM has dozens of threads before you create any (GC, JIT, Finalizer...).
- Threads in one process share code, heap, files and sockets; each has its own registers, stack and thread-locals.
- Processes communicate through IPC (pipes, sockets); threads through shared memory, which needs synchronization.
- TLB: the CPU cache that holds virtual-to-physical address translations.
- Linux has no separate structure for threads; they're scheduled the same way. `clone()` with those flags shares page tables and the file descriptor table. Each thread has its own TID under `/proc/<pid>/task/`. That's how you find the thread burning CPU.
- Of the 1 MB stack, only what's actually used costs RAM. The OS caps the thread count, not the heap.
- Raising `-Xmx` can even make it worse, because the heap crowds out native memory. `pids.max` is the pod's PID limit.
- The root cause is almost always unbounded thread creation: `new Thread()` per request, `newCachedThreadPool()` hit by a burst, every client creating its own pool. Virtual threads suit I/O waits; the JVM unmounts a virtual thread from its carrier while it waits.
::::

## 5. Context switches and the scheduler

**Key idea:** a core runs one thread at a time; switching costs 1–5 µs directly, more through cold caches.

A context switch saves the old thread's registers and program counter into its `task_struct` and loads the new one; across processes it also swaps page tables.

| Kind | Meaning | Many of them suggest |
| --- | --- | --- |
| **Voluntary** | Yields to wait (I/O, lock, `park`) | Waiting on I/O or lock contention |
| **Involuntary** | Time slice ran out while still runnable | Oversubscription or a CPU quota |

```bash
vmstat 1                       # cs: context switches/s machine-wide, r: tasks waiting for a CPU
pidstat -w -t -p <pid> 1       # cswch/s and nvcswch/s per thread
grep ctxt /proc/<pid>/status   # running totals for the main thread
```

::::deep[The Linux scheduler: CFS, EEVDF, time slices and nice]
From 2007 to Linux 6.5 it was **CFS**: each task has a `vruntime` (weighted time already run), runnable tasks sit in a red-black tree, and the task with the smallest `vruntime` runs next. Since **Linux 6.6** (2023) it's **EEVDF**: still fair sharing, plus a "virtual deadline" so latency-sensitive tasks get picked earlier.

The common ideas:

- Each CPU has a **run queue** (the queue of tasks waiting for that CPU).
- A **time slice** is a few ms and shrinks as more tasks wait.
- **nice** from -20 to 19 changes a task's weight. Run batch jobs with `nice -n 10` so they yield to the main service.
::::

**Load average** counts tasks running or waiting for CPU, and on Linux also tasks in `D` (waiting on disk). Load 40 on an 8-core box with idle CPUs usually means a disk or NFS bottleneck: check `wa` and `b` in `vmstat`, then `iostat -x 1`.

:::tradeoff[Sequential versus time-sliced on few cores]{level=mid}
"Running A then B always beats interleaving" holds only for pure CPU work: in exercise 2 (16 jobs, 1 CPU) interleaving finishes the first job after ~450 ms instead of ~50 ms, the average after ~800 ms instead of ~440 ms. It's wrong when there's I/O waiting and when fairness matters (a 2-second request blocks 5 ms ones). CPU-bound pools sized to the cores, I/O-wait pools larger, never one shared pool.
:::

::::deep[Indirect switch costs, concurrency and parallelism]
- The indirect cost is larger because L1/L2 caches are full of the old thread's data; across processes part of the TLB is lost too.
- Oversubscription: more threads want CPU than there are cores.
- **Concurrency** is several tasks making progress (possibly interleaved on one core); **parallelism** is several tasks running at the same instant on several cores.
- For pure CPU work, measured by total time and mean completion time: slicing doesn't reduce work, it only adds switches and cools caches; totals are almost equal.
- The Linux scheduler shares CPU fairly in time slices of a few ms.
::::

## 6. Processes in containers: CPU quotas, CPU counts and signals

**Key idea:** a CPU limit is a quota per 100 ms period, so a container can freeze at low usage; Java must be PID 1 to shut down gracefully.

`resources.limits.cpu: 1` becomes `cpu.max = 100000 100000`: every 100 ms, all threads together get 100 ms of CPU. Eight threads on 8 cores burn the quota in 12.5 ms, then **the whole container** freezes for 87.5 ms.

:::pitfall[CPU throttling raises p99 even when average usage looks low]{level=senior}
The pod uses 40% of its limit, but p99 occasionally gains 50–100 ms, because usage is a per-minute average while the quota is per 100 ms. Check `nr_throttled`, `throttled_usec` in `/sys/fs/cgroup/cpu.stat` or `container_cpu_cfs_throttled_periods_total`. Fix: fewer parallel threads, a higher limit, or requests only.
:::

Since JDK 10 (and 8u191) the JVM derives `availableProcessors()` from the cgroup quota, which sets GC threads, `ForkJoinPool.commonPool()`, carriers and Netty event loops; override with `-XX:ActiveProcessorCount=N`.

Stopping a pod: **SIGTERM** to PID 1, wait `terminationGracePeriodSeconds` (30 seconds by default), then **SIGKILL**; exit code 143 is SIGTERM, 137 is SIGKILL. `server.shutdown=graceful` makes Spring Boot wait for in-flight requests (up to `spring.lifecycle.timeout-per-shutdown-phase`).

:::pitfall[A shell-form ENTRYPOINT keeps SIGTERM away from Java]{level=mid}
`ENTRYPOINT java -jar app.jar` or `["sh", "-c", "java ..."]`: PID 1 is `sh`, which doesn't forward signals, so the pod gets SIGKILL (137). Fix: `["java", "-jar", "app.jar"]`, or `exec java $JAVA_OPTS -jar app.jar`; for a real init use `tini` or `docker run --init`.
:::

::::deep[Throttling, the JVM in containers and shutdown in detail]
- More cores don't help once the quota is spent. A parallel GC cycle or JIT plus a burst of requests can burn the quota in a few ms. `cpu.stat` is cgroup v2. Exercise 2 was throttled in 13/24 periods. Don't set a limit on latency-sensitive services.
- Only the CPU **limit** affects `availableProcessors()`; without a limit the JVM sees every core of the node, not a quota-based count. Building the image correctly (multi-stage Dockerfile, `MaxRAMPercentage`, non-root, exec-form `ENTRYPOINT`) is in [Docker for Spring Boot](/en/posts/docker-cho-spring-boot).
- 137 can also be the OOM killer. Graceful: Spring Boot stops accepting new requests, waits for in-flight ones, then closes the beans.
- The OOM killer is in [part 2](/en/posts/bo-nho-ao-page-cache-va-jvm). The JVM catches SIGTERM and runs shutdown hooks. How SIGTERM, readiness and `preStop` combine into a rolling update that drops no requests is in [Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).
- Shell form: Java is a child process, Spring never shuts down gracefully, and in-flight requests are cut after the grace period. `exec` makes Java replace the shell as PID 1; a real init reaps zombies and forwards signals.
::::

## Exercises

The code runs on JDK 21; the numbers from my machines only show orders of magnitude (use JMH for numbers you can trust).

### Exercise 1: The cost of creating and waking threads

**Task.** Measure (a) the time to create, start and join a platform thread versus a virtual thread; (b) the time for one "hand-off" between two platform threads (one goes to sleep, the other is woken up).

::::deep[Solution 1: code, measurements and explanation]
```java
import java.util.concurrent.locks.LockSupport;

public class ThreadCost {
    static final int N = 10_000;
    static volatile int turn = 0;

    public static void main(String[] args) throws Exception {
        for (int r = 0; r < 3; r++)
            System.out.printf("platform %.1f us, virtual %.2f us, handoff %.2f us%n",
                    startJoin(Thread.ofPlatform()), startJoin(Thread.ofVirtual()), pingPong());
    }

    static double startJoin(Thread.Builder builder) throws InterruptedException {
        Thread[] ts = new Thread[N];
        long t0 = System.nanoTime();
        for (int i = 0; i < N; i++) ts[i] = builder.start(() -> {});
        for (Thread t : ts) t.join();
        return (System.nanoTime() - t0) / 1_000.0 / N;
    }

    static double pingPong() throws InterruptedException {
        int rounds = 100_000;
        Thread[] pair = new Thread[2];
        for (int id = 0; id < 2; id++) {
            int me = id;
            pair[id] = Thread.ofPlatform().unstarted(() -> {
                for (int i = 0; i < rounds; i++) {
                    while (turn != me) LockSupport.park();   // sleep until it's my turn
                    turn = 1 - me;
                    LockSupport.unpark(pair[1 - me]);        // wake the other thread
                }
            });
        }
        turn = 0;
        long t0 = System.nanoTime();
        pair[0].start(); pair[1].start();
        pair[0].join(); pair[1].join();
        return (System.nanoTime() - t0) / 1_000.0 / (2.0 * rounds);
    }
}
```

| Environment | Platform thread | Virtual thread | One hand-off |
|---|---|---|---|
| macOS, Apple M4, 10 cores | 23–28 µs | 0.2–1.7 µs | 1.7–1.9 µs |
| Linux container `--cpus=1` | 20–124 µs | 0.8–2.8 µs | 0.9–3.2 µs |

**Explanation.** A platform thread needs `clone()`, a native stack and a `task_struct`, so it costs 20–50 times more than a virtual thread (an object on the heap). A 1–3 µs hand-off is the price of "sleep, get woken, get scheduled again". Takeaway: don't create a platform thread per request; use a pool, or virtual threads when the work is mostly waiting on I/O.
::::

### Exercise 2: Sequential or interleaved on one CPU

**Task.** Test the "on one core, sequential beats interleaved" principle: 16 identical CPU-bound tasks, run with a 1-thread pool and a 16-thread pool in a container limited to 1 CPU. Measure the total time, when the first task finishes, and the average completion time.

::::deep[Solution 2: code, two runs and explanation]
```java
import java.util.*;
import java.util.concurrent.*;

// docker run --rm --cpus=1 -v $PWD:/lab -w /lab eclipse-temurin:21-jdk java TimeSlicing.java
public class TimeSlicing {
    static long work() {
        long x = 0;
        for (int i = 0; i < 40_000_000; i++) x += (x ^ i) * 31 + 7;
        return x;
    }

    public static void main(String[] args) throws Exception {
        work(); work(); // warm up the JIT
        for (int pool : new int[] {1, 16}) {
            ExecutorService ex = Executors.newFixedThreadPool(pool);
            long t0 = System.nanoTime();
            long[] done = new long[16];
            List<Future<?>> fs = new ArrayList<>();
            for (int i = 0; i < 16; i++) {
                int id = i;
                fs.add(ex.submit(() -> { work(); done[id] = System.nanoTime(); }));
            }
            for (Future<?> f : fs) f.get();
            var s = Arrays.stream(done).mapToDouble(d -> (d - t0) / 1e6).summaryStatistics();
            System.out.printf("pool=%2d total=%4.0f ms | first=%4.0f ms | avg=%4.0f ms%n",
                    pool, s.getMax(), s.getMin(), s.getAverage());
            ex.shutdown();
        }
    }
}
```

Two runs (`availableProcessors=1`):

```text
pool= 1 total= 818 ms | first=  54 ms | avg= 437 ms
pool=16 total= 847 ms | first= 448 ms | avg= 800 ms

pool= 1 total= 977 ms | first=  82 ms | avg= 546 ms
pool=16 total=1087 ms | first= 616 ms | avg=1021 ms
```

**Explanation.** The totals are nearly equal (interleaving is 3–10% slower because of context switches and cold caches), but the average completion time is almost twice as bad: 16 tasks share one CPU, so every one of them finishes near the end.

After the run, the container's `cpu.stat` showed `nr_periods 24, nr_throttled 13, throttled_usec 1062903`: the VM has 2 vCPUs, and the JIT, GC and worker threads ran in parallel and burned the quota fast.
::::

### Exercise 3: Fix the Dockerfile so graceful shutdown works

**Task.** Every time the Dockerfile below is deployed to Kubernetes, about 0.5% of requests fail with 502 and the log never shows "Commencing graceful shutdown". Why, and how do you fix it?

```dockerfile
FROM eclipse-temurin:21-jre
COPY app.jar /app/app.jar
ENTRYPOINT java $JAVA_OPTS -jar /app/app.jar
```

::::deep[Solution 3: exec form and graceful shutdown settings]
The shell form makes `/bin/sh -c` PID 1; SIGTERM never reaches Java, Spring never shuts down gracefully, and the pod is SIGKILLed after 30 seconds. Change it to `ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]`.

Also set:

- `server.shutdown: graceful`, `spring.lifecycle.timeout-per-shutdown-phase: 20s`, `terminationGracePeriodSeconds: 40`.
- A `preStop` `sleep 5`, because removing the pod from the Service's endpoints happens in parallel with SIGTERM.

Verify with `kubectl delete pod`: the log shows "Graceful shutdown complete" and the exit code is 143 or 0, not 137.
::::

## Remember

- [ ] A system call is a trap; unbuffered byte reads are one syscall per byte.
- [ ] Linux treats threads as tasks; platform threads 1:1, virtual threads M:N.
- [ ] `unable to create native thread` is an OS limit, not the heap.
- [ ] High load average with idle CPUs: look for a disk bottleneck.
- [ ] The 100 ms quota throttles a pod at 40% of its limit; the JVM sees CPUs from the limit.
- [ ] Exec-form `ENTRYPOINT` so Java is PID 1 and gets SIGTERM.

## Useful phrases for interviews

- "A system call is a trap into the kernel; on x86-64 it's the `syscall` instruction, not a hardware interrupt."
- "To the Linux kernel, a thread is just a task that shares its address space with other tasks."
- "Context switches have a direct cost of a few microseconds and an indirect cost in cold caches, which is usually bigger."
- "On a single core, interleaving CPU-bound work doesn't save time; it only spreads completion times out."
- "I size CPU-bound pools to the number of cores the JVM sees, which already accounts for the container's CPU limit."
- "Low average CPU with high p99 makes me check `cpu.stat` for throttling."
- "Graceful shutdown only works if Java is PID 1 or something forwards SIGTERM to it."
- "On Linux, load average includes tasks blocked on disk, so a high load doesn't always mean we need more CPU."
