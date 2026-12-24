---
title: "What are a thread dump and a heap dump? Which commands take them?"
level: junior
access: pro
order: 320
subtopic: production-troubleshooting
tags: [thread-dump, heap-dump, jcmd]
related: [java-memory-leak-basics, java-high-cpu-hang-troubleshooting, java-outofmemoryerror-types-memory-leak]
quiz:
  question: "A Java app stops answering requests but CPU is near 0%. To see where the threads are stuck, what do you take first?"
  options:
    - "A thread dump (`jcmd <pid> Thread.print`) to see which line each thread waits on"
    - "A heap dump, because it is lighter and faster to take than a thread dump"
    - "Restart the app and read the startup logs"
    - "Raise `-Xmx` and watch it for another day"
  answer: 0
  why: "A thread dump gives each thread's stack trace: you see at once who waits on a lock, the DB or the network. A heap dump captures heap objects for memory problems and is far heavier and slower."
  wrong:
    - "A heap dump is much heavier and slower, and it shows objects, not the line each thread is stuck on."
    - "A restart erases the stuck state, and startup logs say nothing about where it was stuck."
    - "CPU near 0% means threads are waiting on something, not short of heap; more memory does not unblock them."
---

## Short answer

A **thread dump** captures **what every thread is doing**: use it when the app **hangs, is slow or burns CPU**. A **heap dump** captures **every object on the heap**: use it for **full memory or a suspected leak**. Take both with `jcmd`.

| | Thread dump | Heap dump |
|---|---|---|
| Captures | each thread's stack trace | every object on the heap |
| When | hang, slowness, high CPU | OOM, suspected leak |
| Size | a few hundred KB | close to the heap size |
| Read with | plain text | Eclipse MAT, VisualVM |

**3 points to say:**

1. Thread dump: where threads are stuck.
2. Heap dump: which objects take the memory.
3. Turn on a dump on OOM in advance.

## 1. Which commands take them?

A thread dump is a photo of what every employee is doing at 10 o'clock; a heap dump is a full stock count of the warehouse.

```bash
jcmd                                     # list Java processes and pids
jcmd <pid> Thread.print > threads.txt    # thread dump (or jstack <pid>)
jcmd <pid> GC.heap_dump /tmp/heap.hprof  # heap dump
```

## 2. How do you read a thread dump?

- Take **3, ~5 seconds apart**: a thread sitting on the same line in all 3 is the stuck spot.
- `BLOCKED`: waiting for a lock; `WAITING`: waiting for another thread or for work; `RUNNABLE`: running or waiting on network I/O.
- Many threads stuck on the same line (say, a DB connection) is the main clue.

## 3. What should you watch with heap dumps?

- Taking one **pauses** the app for seconds to tens of seconds; the file is close to the heap size.
- It holds real data (passwords, tokens, customer info): keep it private and delete it after analysis.
- Turn on `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps` in advance to get a dump the moment OOM hits.

## Follow-up questions

- **How do you take one in Docker?** `docker exec <container> jcmd 1 Thread.print`; the image needs a JDK (with `jcmd`).
- **Does Spring Boot have this built in?** Actuator has `/actuator/threaddump` and `/actuator/heapdump`; protect them, never expose them publicly.
- **Trap:** "One thread dump is enough." One is a single moment; only comparing several tells you a thread is stuck, not just passing by.
