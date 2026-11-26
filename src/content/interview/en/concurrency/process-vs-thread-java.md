---
title: "What is the difference between a process and a thread? And concurrency vs parallelism?"
level: junior
access: free
order: 10
tags: [thread, process, os]
posts: [he-dieu-hanh-kernel-process-thread, thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, java-virtual-threads, thread-pool-sizing]
---

## Short answer

A process is a running program with its own memory space, isolated by the OS; a thread is a path of execution inside a process. Threads share the heap but each has its own stack and registers. Because they share memory, threads communicate cheaply but must synchronize. Concurrency means several tasks make progress at the same time (possibly interleaved on one core); parallelism means they literally run at the same instant on multiple cores.

## Deep dive

| | Process | Thread |
|---|---|---|
| Memory | Own virtual address space | Shared heap, own stack |
| Create/destroy | Expensive (fork, page tables) | Cheaper, but still an OS thread |
| Failure | A crash doesn't affect other processes | One thread corrupting the heap takes down the whole JVM |
| Communication | IPC, sockets, pipes | Shared variables |

A JVM is one process; each `java.lang.Thread` (platform thread) maps 1:1 to an OS thread, with a default stack of about 1 MB (`-Xss`). Reading a file, opening a socket or `Thread.sleep` all end up as **system calls** into the kernel.

**Context switch**: when the kernel swaps the running thread it saves/restores registers and the CPU caches go cold. Switching between two threads of the same process is cheaper than between processes because the page tables don't change and the TLB isn't flushed. With thousands of runnable threads, switching and cache misses become significant.

`OutOfMemoryError: unable to create native thread` can happen with plenty of free heap, because thread stacks live outside the heap and are bounded by native memory, `ulimit -u` or the container's pid limit.

## Tips & follow-ups

- Follow-up: "How do Java threads map to OS threads?" → platform threads are 1:1; virtual threads are M:N on a few carrier threads.
- Concurrency without parallelism: one core interleaving two requests; parallelism: `parallelStream` on 8 cores.
- Senior signal: quote concrete costs (~1 MB stack, microseconds per context switch) and explain how that leads to thread pools and virtual threads.
- **Common misconception:** "more threads means faster". For CPU-bound work, threads beyond the core count only add context switches.
