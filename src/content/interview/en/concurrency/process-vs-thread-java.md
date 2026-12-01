---
title: "What is the difference between a process and a thread? And concurrency vs parallelism?"
level: junior
access: free
order: 110
subtopic: thread-basics
tags: [thread, process, os]
posts: [he-dieu-hanh-kernel-process-thread, thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, java-virtual-threads, thread-pool-sizing]
quiz:
  question: "What do two threads in the same JVM share?"
  options:
    - "Nothing: each thread has its own memory isolated by the OS"
    - "One stack for fast method calls, while each has its own heap"
    - "The heap, while each thread has its own stack"
    - "Both heap and stack, so local variables need synchronization too"
  answer: 2
  why: "Threads live inside a process, so they share the heap, while the stack (local variables, frames) is private. Memory isolated by the OS describes a process, not a thread."
---

## Short answer

A **process** is a running program with **its own memory**, isolated by the OS; a **thread** is a path of execution **inside a process**, **sharing the heap** but with **its own stack**. **Concurrency** is many tasks making progress together, **parallelism** is many tasks **truly running at the same time** on several cores.

```mermaid
flowchart TD
  P["JVM process<br/>own memory"] --> H["Shared heap"]
  P --> T1["Thread 1<br/>own stack"]
  P --> T2["Thread 2<br/>own stack"]
  T1 -->|"read, write"| H
  T2 -->|"read, write"| H
  H --> S["Needs synchronization"]
```

**3 points to say:**

1. **Process**: own memory, isolated, talks via IPC; **thread**: **shared heap, own stack**, cheap communication but needs synchronization.
2. A **platform thread** maps **1:1** to an OS thread (~1 MB stack); a context switch between threads is cheaper than between processes but **not free**.
3. **Concurrency** is structure (can interleave on one core); **parallelism** is simultaneous execution and needs several cores.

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

## Follow-up questions

- **`OutOfMemoryError: unable to create native thread` with free heap?** Thread stacks live outside the heap and are limited by native memory, `ulimit -u` or the container's pid limit.
- **Where do these costs lead?** To thread pools, and then to virtual threads.
- **Trap:** "More threads means faster." For CPU-heavy work, more threads than cores only add context switches.
