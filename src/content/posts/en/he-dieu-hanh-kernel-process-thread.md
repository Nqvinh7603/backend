---
title: "Operating systems for backend engineers: kernel, system calls, processes and threads"
description: "The kernel and system calls, user mode and kernel mode, processes, threads and the PCB, context switches, the Linux scheduler, and how they show up in the JVM and in containers: 1:1 threads, virtual threads, CPU quotas, PID 1 and SIGTERM."
date: 2026-11-18
area: concurrency
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kernel, system-call, process, context-switch, linux-scheduler, cgroups]
---

> **Operating systems for backend engineers** series: **1. Kernel, processes and threads** · [2. Virtual memory and the page cache](/en/posts/bo-nho-ao-page-cache-va-jvm) · [3. I/O models and epoll](/en/posts/io-model-epoll-va-file-descriptor)

:::summary
```mermaid
flowchart TB
  A["Applications: JVM, PostgreSQL, Nginx"] -->|"system call"| K["Kernel"]
  K --> C["CPU: the scheduler hands out time slices"]
  K --> M["Memory"]
  K --> D["Disks, network cards"]
```

- A **system call** is a trap into kernel mode, ~100 ns to a few µs; the harm comes from calling it too often.
- To Linux, a thread is just a task sharing page tables; Java platform threads are 1:1, virtual threads M:N.
- Linux load average also counts tasks waiting on disk, so high load doesn't always mean a CPU shortage.
- A CPU limit is a quota per 100 ms period: low average usage can still be **throttled**, raising p99.
- A shell-form `ENTRYPOINT` makes `sh` PID 1, and Java never receives SIGTERM.

**Read on if:** you've seen load 40 with idle CPUs, `unable to create native thread` with heap to spare, or requests cut off on every deploy.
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

## 1. The problem

A pod uses **40%** of its CPU limit, yet p99 occasionally gains 50–100 ms. The same week, every deploy fails 0.5% of requests with 502, and the log never shows "Commencing graceful shutdown".

## 2. Key idea

The **kernel** is the only part that touches hardware directly. Applications in **user mode** read files or send packets through system calls. Reading a file byte by byte without a buffer is one syscall per byte.

A **process** has its own memory; **threads** run inside it and share that memory. To Linux, a thread is a `task_struct` sharing page tables. `top -H -p <pid>` lists each thread.

| Symptom | Root cause | Check with |
| --- | --- | --- |
| Load 40 on 8 cores, CPU idle | load includes tasks waiting on disk (`D`) | `vmstat 1` columns `wa`, `b`; `iostat -x 1` |
| `unable to create native thread` | hit `ulimit -u`, `pids.max`, or out of virtual memory for stacks | `ls /proc/<pid>/task \| wc -l` |
| p99 up despite low usage | quota used up within the 100 ms period | `nr_throttled` in `cpu.stat` |
| Requests cut during deploys | Java isn't PID 1 and never gets SIGTERM | exit code 137 instead of 143 |

### 2.1 Why does a container get throttled?

`limits.cpu: 1` means every 100 ms, all threads together get 100 ms of CPU. 8 threads on 8 cores burn the quota in 12.5 ms, then **the whole container** freezes for 87.5 ms. Usage is averaged per minute; the quota is counted per 100 ms.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| CPU limit | you must contain noisy neighbours on the node | latency-sensitive services with many parallel threads |
| CPU request only | API services needing a stable p99 | tight nodes needing hard isolation |
| Virtual threads | I/O-bound work | pure CPU work |

The JVM derives `availableProcessors()` from the quota (GC threads, `ForkJoinPool`); override with `-XX:ActiveProcessorCount`.

## 3. In practice

An exec-form Dockerfile: Java is PID 1.

```dockerfile
FROM eclipse-temurin:21-jre
COPY app.jar /app/app.jar
# exec: Java replaces the shell as PID 1 and receives SIGTERM
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
```

Stopping a pod: SIGTERM to PID 1, wait `terminationGracePeriodSeconds` (30 s by default), then SIGKILL. Exit 143 is SIGTERM, 137 is SIGKILL. Spring Boot below 3.4 needs `server.shutdown=graceful`; it is the default since 3.4. To count a process's syscalls: `strace -c -f -p <pid>` (slows it badly, use briefly).

::::deep[Context switches, the scheduler, and sequential versus interleaved]
- A **context switch** saves the old thread's registers and loads the new one: 1–5 µs directly, more indirectly because caches and the TLB go cold. Switching processes also swaps page tables.
- Many **voluntary** switches (yielding for I/O or locks) signal waiting; many **involuntary** ones (time slice used up) signal too many threads for the cores, or quota throttling.
- Since Linux 6.6 the scheduler is **EEVDF** (CFS before that): fair sharing in time slices of a few ms, plus virtual deadlines for latency-sensitive tasks.
- Pure CPU work on 1 core, 16 jobs of 50 ms each: run one after another, the first finishes at 50 ms and the average is ~425 ms; interleaved in small slices, every job finishes near 800 ms. With I/O waits or fairness needs, interleaving wins. Don't put CPU-bound and I/O-bound work in the same pool.
- `System.nanoTime()` usually doesn't enter the kernel thanks to the **vDSO** (~20 ns), except on some VMs whose clocksource doesn't support it.
::::

## 4. Working with AI

**Hand to AI:** Dockerfiles, Kubernetes manifests, summarising `vmstat` output and thread dumps.

**Check in AI-written code:**

- [ ] `ENTRYPOINT` is exec form or uses `exec`; Java is PID 1.
- [ ] Graceful shutdown is on (default since Spring Boot 3.4) and the grace period exceeds the shutdown time.
- [ ] Latency-sensitive services have no tight CPU limit, or `nr_throttled` has been checked.
- [ ] Thread counts are bounded; no new thread per request.

## 5. Exercises

### Exercise 1: Review a Dockerfile

The AI wrote the Dockerfile below, calling it "standard, with `JAVA_OPTS`". Every deploy, ~0.5% of requests fail with 502 and the log never shows "Commencing graceful shutdown". Why, and how do you fix it?

```dockerfile
FROM eclipse-temurin:21-jre
COPY app.jar /app/app.jar
ENTRYPOINT java $JAVA_OPTS -jar /app/app.jar
```

::::deep[Solution to Exercise 1]
Shell form makes `/bin/sh -c` PID 1; `sh` doesn't forward SIGTERM to Java, Spring never shuts down gracefully, and the pod is SIGKILLed after 30 seconds (exit 137).

Fix: `ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]`. Add `server.shutdown: graceful`, `spring.lifecycle.timeout-per-shutdown-phase: 20s`, `terminationGracePeriodSeconds: 40`, and a `preStop` `sleep 5`, because removing the endpoint from the Service happens in parallel with SIGTERM.
::::

### Exercise 2: Read a high-load incident

An 8-core machine has load average 40, `top` shows 12% user CPU, `vmstat 1` shows `b` = 30 and `wa` = 70. API p99 rises from 200 ms to 4 s. A colleague proposes adding 8 cores. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** Linux load counts tasks waiting on disk (`D`). `b` = 30 and `wa` = 70 mean an I/O bottleneck, not a CPU shortage; more cores won't help.
- **15 minutes:** `iostat -x 1` to find the disk at ~100% `%util` with high `await`; `iotop` or `pidstat -d 1` to find the heavy writer (often log floods, backups, a hung NFS mount). Pause it.
- **Root fix:** asynchronous logging or a lower log level, separate data and log disks, backups outside peak hours; alert on disk `await`.
::::

## Summary

- A system call is a trap; only calling it too often hurts.
- A Linux thread is a task; platform threads are 1:1, virtual threads M:N.
- `unable to create native thread` is an OS limit, not the heap.
- High load with idle CPUs: look for disk bottlenecks.
- CPU quota is counted per 100 ms; Java must be PID 1 to receive SIGTERM.

Read more: [Part 2: Virtual memory and the page cache](/en/posts/bo-nho-ao-page-cache-va-jvm).

## Useful phrases for interviews

- "A system call is a trap into the kernel; on x86-64 it's the `syscall` instruction, not a hardware interrupt."
- "To the Linux kernel, a thread is just a task that shares its address space with other tasks."
- "Context switches have a direct cost of a few microseconds and an indirect cost in cold caches, which is usually bigger."
- "On a single core, interleaving CPU-bound work doesn't save time; it only spreads completion times out."
- "I size CPU-bound pools to the number of cores the JVM sees, which already accounts for the container's CPU limit."
- "Low average CPU with high p99 makes me check `cpu.stat` for throttling."
- "Graceful shutdown only works if Java is PID 1 or something forwards SIGTERM to it."
- "On Linux, load average includes tasks blocked on disk, so a high load doesn't always mean we need more CPU."
