---
title: "What is the difference between a process and a thread? And concurrency vs parallelism?"
level: junior
access: free
order: 110
subtopic: thread-basics
tags: [thread, process, os]
posts: [he-dieu-hanh-kernel-process-thread, thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, java-virtual-threads, thread-pool-sizing]
---

## Short answer

A **process** is a running program with **its own memory space**, isolated by the OS; a **thread** is a line of execution **inside a process**, where threads **share the heap** but each has **its own stack and registers**. Shared memory makes communication cheap but requires synchronization. **Concurrency** means several tasks make progress (possibly interleaved on one core); **parallelism** means several tasks **truly run at the same time** on several cores.

## 1. How do processes and threads differ?

| Criterion | Process | Thread |
|---|---|---|
| Memory | own (virtual address space) | shared heap, own stack |
| Create/destroy | expensive (fork, page tables) | cheaper, but still an OS thread |
| Failure | a crash doesn't affect other processes | one thread corrupting the heap breaks the whole JVM |
| Communication | IPC, sockets, pipes | shared variables |

## 2. Where do Java threads fit?

- **A JVM is one process**.
- **Each platform thread** (`java.lang.Thread`) maps **1:1** to an OS thread, with a ~1 MB default stack (`-Xss`).
- **Virtual threads** map **M:N**, running on a few carrier threads.
- Reading files, opening sockets and `Thread.sleep` all end in **system calls** into the kernel.

## 3. What does a context switch cost?

When the kernel switches the running thread it **saves/restores registers** and **cools the CPU caches**.
- Between two threads **of the same process** it's cheaper than between processes: no page-table switch, no TLB flush.
- With thousands of threads running, switch costs (a few microseconds each) and cache misses start to matter.

## 4. How do concurrency and parallelism differ?

| Criterion | Concurrency | Parallelism |
|---|---|---|
| Meaning | many tasks making progress | many tasks running at once |
| Needs several cores | No | Yes |
| Example | one core interleaving two requests | `parallelStream` on 8 cores |

## Summary

- Process: own, isolated memory. Thread: shared heap, own stack.
- Platform threads map 1:1 to OS threads, ~1 MB stack.
- Switching threads is cheaper than switching processes, but not free.
- Concurrency is structure; parallelism is simultaneous execution.

## Follow-up questions

- **`OutOfMemoryError: unable to create native thread` with free heap?** Thread stacks live outside the heap and are limited by native memory, `ulimit -u` or the container's pid limit.
- **Where do these costs lead?** To thread pools, and then to virtual threads.
- **Trap:** "More threads means faster." For CPU-heavy work, more threads than cores only add context switches.
