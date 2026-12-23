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

A **process** is a running program with **its own memory**; a **thread** is a line of execution **inside a process**, **sharing the heap** but with **its own stack**.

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

## 1. How do processes and threads differ?

Like companies and employees: each company (process) has its own office; employees (threads) of one company share the document store (heap) but each has their own desk (stack).

| | Process | Thread |
|---|---|---|
| Memory | own, isolated by the OS | shared heap, own stack |
| Communication | IPC, sockets | shared variables |
| Creation cost | high | lower |

## 2. Where do Java threads fit?

One JVM is one process. Each platform thread maps to an OS thread (~1 MB stack); virtual threads are managed by the JVM and run on a few real threads.

## 3. Concurrency vs parallelism?

- **Concurrency**: many tasks making progress, possibly interleaved on one core (one cook juggling several dishes).
- **Parallelism**: many tasks truly running at once on several cores (several cooks).

## Follow-up questions

- **What does a context switch cost?** Saving and reloading registers, a cold cache; cheaper between threads than processes but not free.
- **Does one crashing thread kill the JVM?** An exception only ends that thread; a native crash can kill the whole process.
- **Trap:** "Two threads have separate memory, so no synchronization is needed." They share the heap, so shared data must be synchronized.
