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

A thread dump shows which line of code each thread is on; take one when the app hangs, slows down or burns CPU. A heap dump records the objects on the heap; take one when memory fills up. Both come from `jcmd`.

| | Thread dump | Heap dump |
|---|---|---|
| Captures | each thread's stack trace | objects on the heap |
| When | hang, slowness, high CPU | OOM, suspected leak |
| Size | a few hundred KB | can approach the heap size |
| Read with | plain text | Eclipse MAT, VisualVM |

**3 points to say:**

1. Thread dump: where threads are stuck.
2. Heap dump: which objects take the memory.
3. Turn on a dump on OOM in advance.

## 1. Take a thread dump and heap dump with `jcmd`

No responses, CPU near 0%, a silent log. Restarting now throws the evidence away. Find the pid and take the dump first:

```bash
jcmd                                     # list Java processes and pids
jcmd <pid> Thread.print > threads.txt    # thread dump (or jstack <pid>)
jcmd <pid> GC.heap_dump /tmp/heap.hprof  # heap dump
```

This hang only needs the second command. Run it three times, about 5 seconds apart.

## 2. Compare several thread dumps

Look for threads sitting on the same line in all three. If a whole batch is waiting for a DB connection, the pool is empty and the next job is finding who holds the connections.

`BLOCKED` means waiting for a lock, `WAITING` means waiting for another thread or for work. `RUNNABLE` is a little misleading: the thread may be computing, or it may be waiting for data from the network.

## 3. Risks of a production heap dump

The app stands still while the file is written, and a bigger heap takes longer. In production, take that machine out of the load balancer first. The file holds real data, including tokens and customer details, so keep it private and delete it when you're done.

OOM tends to strike when nobody is watching. Turn on `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps` beforehand and the JVM writes the dump itself.

## Follow-up questions

- **How do you take one in Docker?** `docker exec <container> jcmd 1 Thread.print`; the image must include `jcmd`, which ships with the JDK.
- **Does Spring Boot have this built in?** Actuator has `/actuator/threaddump` and `/actuator/heapdump`. Don't expose them publicly.
- **Trap:** Drawing a conclusion from a single thread dump often blames the wrong line, since a thread may just be passing through it.
