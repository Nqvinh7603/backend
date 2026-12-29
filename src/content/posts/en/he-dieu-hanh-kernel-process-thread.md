---
title: "Operating systems for backend engineers: kernel, system calls, processes and threads"
description: "A pod uses only 40% of its CPU yet sometimes answers 50 to 100 ms late, and every deploy drops a few requests. In both cases the operating system is doing its job. This post goes from those two problems to quotas, threads, system calls and SIGTERM."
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
A container's CPU limit is counted per 100 ms, so a pod with low average usage can still be made to stand and wait. Java threads are operating system threads, with limits of their own outside the heap. During a deploy, only process number 1 in the container gets the shutdown signal, so make sure that process is Java.
:::

::::sheet
### The role of the kernel in an operating system
The kernel is the core of the operating system. It runs with the highest privilege and controls the hardware, which apps use by making system calls.

- Apps just call `read(fd, buf, n)`; drivers control the device
- One crashing app doesn't break the others
- Hundreds of processes share a few cores
- The Linux kernel includes scheduler, network and drivers (monolithic)

### System calls and kernel mode
Apps run in user mode, where the CPU refuses privileged instructions. A system call is a **trap**, a deliberate switch to kernel mode, and each one costs from about 100 ns to a few µs.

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

### Processes and threads in Linux
Each process has its own memory, and the threads inside it share that memory. Linux tracks both with a `task_struct`, and each Java platform thread is one operating system thread.

| | Process | Thread |
| --- | --- | --- |
| Address space | Own | Shared |
| When one crashes | Other processes keep running | Can stop the whole process |
| Context switch | Swaps page tables, loses TLB | Keeps page tables |

### Context switches and load average
Each thread switch costs a few µs, plus the time to refill the CPU caches. Linux **load average** also counts tasks waiting on disk (state `D`), so a high load doesn't always mean a CPU shortage.

```bash
vmstat 1                  # cs: switches/s, r: waiting
pidstat -w -t -p <pid> 1  # voluntary and involuntary
top -H -p <pid>           # %CPU per Java thread
```

### CPU quota and throttling in containers
With `limits.cpu: 1`, the whole container may use 100 ms of CPU in each 100 ms period. Many threads running at once use it up early, and **throttling** stops the container until the next period.

```mermaid
flowchart TD
  A["limits.cpu: 1 → cpu.max 100000 100000"] --> B["8 threads run in parallel"]
  B --> C["100 ms quota gone after 12.5 ms"]
  C --> D["Frozen until the next period"]
  D --> E["p99 rises at 40% average usage"]
```

### SIGTERM and PID 1 in containers
To stop a pod, Kubernetes sends SIGTERM to **PID 1**, waits 30 seconds, then sends SIGKILL. A shell-form `ENTRYPOINT` usually makes `sh` PID 1, and `sh` doesn't forward signals to Java.

- Use exec form, `["java", "-jar", "app.jar"]`
- In a script, write `exec java $JAVA_OPTS -jar app.jar`
- Exit code 143 means stopped after SIGTERM, 137 means SIGKILL
- If the container needs an init process, use `tini`

### Remember
- Read files through a buffer to make fewer system calls.
- Many virtual threads share a few carrier threads.
- Size CPU-bound pools to the core count; I/O pools can be larger.
- The JVM derives `availableProcessors()` from the cgroup quota.
### Interview points
- Is a system call a hardware interrupt? → No, it is a trap made by the `syscall` instruction.
- Why is load 40 on 8 cores with an idle CPU? → Usually a slow disk, because Linux counts `D` tasks.
- Why is a pod at 40% CPU slow? → It may be throttled; check `cpu.stat`.
### Common mistakes
- Raising `-Xmx` for `unable to create native thread`.
- Calling `FileInputStream.read()` byte by byte, one system call each.
- Leaving `exec` out of the start script, so Java never gets SIGTERM.
::::

The dashboard says the pod uses only 40% of the CPU it was given. Even so, p99 now and then jumps by 50 to 100 ms, at no particular time. Neither the log nor the code shows a cause, because the delay comes from the operating system.

That same week, about 0.5% of requests fail with 502 on every deploy. The two sound unrelated, but to fix either one you need to know what the operating system is doing.

## A CPU limit throttles a pod that averages 40% CPU

`limits.cpu: 1` sounds like "one core", but the kernel counts it as running time. In every 100 ms, all the threads in the container together may use 100 ms of CPU. If the node has 8 cores and 8 of your threads happen to compute at once, the quota is gone after 12.5 ms. For the remaining 87.5 ms the whole container stands still, including the thread that is answering a customer. This is called throttling.

The dashboard averages over a minute, so it doesn't show. The kernel's own counter does:

```bash
kubectl exec <pod> -- cat /sys/fs/cgroup/cpu.stat   # nr_throttled climbing steadily means throttling
```

For an API that needs steady response times, I usually set only the CPU request and leave out the limit. The request still reserves your share when the node is busy, and you can use more when it is idle. The price is that a misbehaving pod can take CPU from its neighbours, so on a node shared by several teams you still want a limit, just a generous one.

If you remove the limit, remember one thing. The JVM looks at the quota to guess how many cores it has, and from that picks the number of threads for the GC and the `ForkJoinPool`. Without a quota it sees the whole node, and on a 64-core machine it creates a lot of threads. Set `-XX:ActiveProcessorCount` to state the number you want.

## The Linux kernel schedules Java platform threads

The kernel, the core of the operating system, decides which thread gets to run. It lets each thread run for a few milliseconds and then switches to another. Every Java platform thread is a real thread that the kernel has to schedule, and `top -H -p <pid>` lists them one by one.

A switch costs a few microseconds, plus the time to load data back into the CPU's caches. So for pure computation, having more threads than cores only adds the cost of switching back and forth.

Waiting for a database or an HTTP call is different, because a waiting thread uses no CPU. Virtual threads were made for this: thousands of them share a few real threads, and whichever is waiting gives up its place.

One error that often gets the wrong fix is `OutOfMemoryError: unable to create native thread`. People see OutOfMemory, raise `-Xmx`, and it fails even sooner. Thread stacks live outside the heap, so a bigger heap leaves less room for threads. Count them with `ls /proc/<pid>/task | wc -l`, compare with `ulimit -u` and the container's `pids.max`, then look for the place that creates threads without a limit.

The kernel also controls access to the hardware. Your code isn't allowed to read the disk or use the network card directly. It has to ask the kernel, and each request is a system call that costs from about 100 nanoseconds to a few microseconds. A single call is negligible. Read a file byte by byte without a buffer and every byte costs one system call, so a 20 MB file takes several seconds. This is explained in [part 3](https://steelreed.com/en/posts/io-model-epoll-va-file-descriptor/).

## Java must be PID 1 to receive SIGTERM during a deploy

To replace a pod, Kubernetes sends SIGTERM to process number 1 (PID 1) in the container, waits 30 seconds, and kills it with SIGKILL if it is still there. When Spring Boot gets SIGTERM, it finishes the requests in progress and then stops; this has been the default since 3.4. That leaves one condition: process number 1 has to be Java.

```dockerfile
FROM eclipse-temurin:25-jre-noble
COPY app.jar /app/app.jar
# exec: Java replaces the shell as PID 1 and receives SIGTERM
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
```

With `exec`, Java replaces the shell process and keeps PID 1. Without it, Java is usually only a child process of the shell. To check quickly, run `cat /proc/1/cmdline` in the pod and look at the exit code. 143 means Java stopped by itself after SIGTERM, 137 means it was killed by SIGKILL.

## Exercises

### Exercise 1: Find the shutdown bug in a Dockerfile and start.sh

The AI wrote these two files with the note "uses exec form, shuts down gracefully". On every deploy about 0.5% of requests fail with 502, and the log never shows "Commencing graceful shutdown". Why, and how do you fix it?

```dockerfile
FROM eclipse-temurin:25-jre-noble
COPY app.jar start.sh /app/
ENTRYPOINT ["/app/start.sh"]
```

```bash
#!/bin/sh
java $JAVA_OPTS -jar /app/app.jar
```

::::deep[Solution to Exercise 1]
The Dockerfile does use exec form, but what it runs is the script. Process number 1 is `sh` and Java is its child. SIGTERM reaches `sh`, `sh` doesn't pass it on, and 30 seconds later the whole pod gets SIGKILL with exit code 137.

One word fixes it: `exec java $JAVA_OPTS -jar /app/app.jar`.

A few 502s may remain, because Kubernetes removes the pod from the Service in parallel with sending SIGTERM. Add a `preStop` that sleeps for 5 seconds, and set `terminationGracePeriodSeconds` above the sleep plus the shutdown time, for example 40 seconds. Details are in [the graceful shutdown post](https://steelreed.com/en/posts/graceful-shutdown-spring-boot-khong-rot-request/).

`ENTRYPOINT java $JAVA_OPTS -jar app.jar` without square brackets deserves suspicion as well. Some shells `exec` the Java command by themselves and some don't, so don't rely on it.
::::

### Exercise 2: Load average 40 with an idle CPU

An 8-core machine shows a load average of 40. `top` reports 12% user CPU. In `vmstat 1`, column `b` is 30 and `wa` is 70. API p99 has gone from 200 ms to 4 seconds. A colleague suggests adding 8 cores. What do you think, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
More cores won't help. Load average on Linux also counts threads waiting for the disk. `b` at 30 and `wa` at 70 show that the CPU is idle and the threads are queueing for the disk.

In the first 15 minutes, run `iostat -x 1` to see which disk has a high `await`, then `pidstat -d 1` to see which process is writing so much. It is usually a flood of logs, a backup, or a network drive that hangs. Pause it.

After that, move logs off the data disk, lower the log level, and shift backups out of peak hours. Alert on the disk's `await`, because load average doesn't tell you where things are stuck.
::::

## Useful phrases for interviews

- "A system call is a trap into the kernel; on x86-64 it's the `syscall` instruction, not a hardware interrupt."
- "To the Linux kernel, a thread is just a task that shares its address space with other tasks."
- "Context switches have a direct cost of a few microseconds and an indirect cost in cold caches, which is usually bigger."
- "On a single core, interleaving CPU-bound work doesn't save time; it only spreads completion times out."
- "I size CPU-bound pools to the number of cores the JVM sees, which already accounts for the container's CPU limit."
- "Low average CPU with high p99 makes me check `cpu.stat` for throttling."
- "Graceful shutdown only works if Java is PID 1 or something forwards SIGTERM to it."
- "On Linux, load average includes tasks blocked on disk, so a high load doesn't always mean we need more CPU."
