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

The dashboard says the pod uses only 40% of its CPU, yet p99 now and then jumps by 50 to 100 ms. That same week, about 0.5% of requests fail with 502 on every deploy. Neither the log nor the code shows a cause, because both problems come from how the operating system runs the process.

## A CPU limit throttles a pod that averages 40% CPU

**A CPU limit is counted per 100 ms, so a few threads running at once use up the quota and the whole container stands still.**

`limits.cpu: 1` means that in every 100 ms, all the threads together may use 100 ms of CPU. Eight threads computing on an 8-core node use it up in 12.5 ms, then stand still for 87.5 ms (throttling). The dashboard averages over a minute and hides it:

```bash
kubectl exec <pod> -- cat /sys/fs/cgroup/cpu.stat   # nr_throttled climbing steadily means throttling
```

- For an API that needs steady responses, usually set only the CPU request and leave out the limit. You keep your share when the node is busy and can use more when it is idle.
- In return, a misbehaving pod can take CPU from its neighbours. A node shared by several teams still needs a limit, just a generous one.
- Without a limit, set `-XX:ActiveProcessorCount`. The JVM guesses its cores from the quota; with none, it sees all 64 cores of the node and creates a lot of threads for the GC and `ForkJoinPool`.

## The Linux kernel schedules Java platform threads

**Every platform thread is a real kernel thread, so for computation, having more threads than cores only adds switching time.**

| Work | Cost or approach |
| --- | --- |
| Switching threads | A few microseconds, plus reloading the CPU's caches |
| Waiting for a database or HTTP | Uses no CPU. Virtual threads fit here: thousands share a few real threads |
| System call (asking the kernel to read the disk or use the network) | About 100 nanoseconds to a few microseconds each |

Reading a 20 MB file byte by byte without a buffer takes several seconds, because every byte costs one system call. See [part 3](https://steelreed.com/en/posts/io-model-epoll-va-file-descriptor/).

On `OutOfMemoryError: unable to create native thread`, don't raise `-Xmx`. Thread stacks live outside the heap, so a bigger heap leaves less room for them.

1. Count threads with `ls /proc/<pid>/task | wc -l`, or list them with `top -H -p <pid>`.
2. Compare with `ulimit -u` and the container's `pids.max`.
3. Find the place that creates threads without a limit.

## Java must be PID 1 to receive SIGTERM during a deploy

**Java must be process number 1 in the container to receive SIGTERM and finish the requests in progress before it stops.**

1. Kubernetes sends SIGTERM to PID 1 and waits 30 seconds.
2. When Spring Boot gets it, it finishes the requests and stops, by default since 3.4.
3. If it is still running after that, it is killed with SIGKILL.

```dockerfile
FROM eclipse-temurin:25-jre-noble
COPY app.jar /app/app.jar
# exec: Java replaces the shell as PID 1 and receives SIGTERM
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
```

With `exec`, Java replaces the shell process and keeps PID 1. Without it, Java is usually only a child of the shell. Check with `cat /proc/1/cmdline` in the pod and the exit code: 143 means Java stopped by itself after SIGTERM, 137 means SIGKILL.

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
