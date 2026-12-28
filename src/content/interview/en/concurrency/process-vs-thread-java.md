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
  wrong:
    - "That is a process. Threads inside one process see the same memory."
    - "The other way round: the heap is shared and each thread has its own stack."
    - "Local variables sit on a private stack that other threads cannot touch. Shared objects on the heap are what need synchronization."
---

## Short answer

A process is a running program with its own memory. A thread is a line of execution inside a process: threads share the heap, and each has its own stack.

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

1. Processes are isolated, talk via IPC.
2. Threads are cheaper but need synchronization.
3. Concurrency is not parallelism.

## 1. Processes have their own memory, threads share a heap

Run `java -jar app.jar` twice and the operating system creates two processes, each with its own JVM. Change a `static` variable in one and the other never knows; to talk they need a socket, a file or some other form of IPC.

Inside each JVM there are many threads. Two threads holding the same `List` on the heap are changing that very `List`, so they need synchronization. Local variables sit on each thread's own stack, where other threads can't reach them.

Inside one app, use threads, which are cheaper; split into processes when one side must survive the other crashing.

## 2. Platform threads, virtual threads and OS threads

Each platform thread maps to one OS thread, with a default stack of about 1 MB on 64-bit Linux. Virtual threads are managed by the JVM, and a great many run on a few OS threads.

## 3. How concurrency differs from parallelism

On a single-core machine two threads take turns in short slices, so both jobs move forward. That is concurrency. Add a second core so both run at the same instant, and you have parallelism. A web server that mostly waits on a DB gains from concurrency even with few cores; compressing video needs more real cores.

## Follow-up questions

- **What does a context switch cost?** Saving and reloading registers, plus a cold cache. It's cheaper between threads of one process than between processes.
- **Does one crashing thread kill the JVM?** An exception only ends that thread; a crash in native code can take the whole process down.
- **Trap:** Seeing that each thread has its own stack and deciding synchronization isn't needed. Objects still live on the shared heap, and two threads changing one will corrupt the data.
