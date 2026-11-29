---
title: "The heap has free space but you still get OutOfMemoryError: what could it be? How do you chase a production memory leak?"
level: senior
access: pro
order: 310
subtopic: production-troubleshooting
tags: [oom, memory-leak, troubleshooting, metaspace]
posts: [garbage-collector-g1-zgc-va-oom, jvm-vung-nho-va-classloader]
related: [java-gc-reachability-generations-references, g1-vs-zgc-gc-tuning, jvm-class-loading-parent-delegation]
---

## Short answer

`OutOfMemoryError` **isn't only about the heap**: its message tells you **which area ran out**. An OOM with free heap usually means **metaspace, direct memory, thread limits**, or humongous objects/fragmentation. For a suspected leak: **confirm it from the post-GC heap trend**, take a **heap dump**, inspect the **dominator tree** and the **path to GC roots**, fix and verify.

## 1. What does each OOM message mean?

| Message | Usual cause |
|---|---|
| `Java heap space` | the heap is full of live objects |
| `GC overhead limit exceeded` | over 98% of time in GC while reclaiming under 2% of the heap |
| `Metaspace` | classloader leak: redeploys on Tomcat, unbounded dynamic classes (CGLIB, Groovy) |
| `Direct buffer memory` | `ByteBuffer.allocateDirect`, Netty pools, exceeding `-XX:MaxDirectMemorySize` |
| `unable to create native thread` | too many threads, `ulimit -u`, no native RAM left for stacks |
| `Requested array size exceeds VM limit` | asking for an array bigger than the JVM allows |

## 2. What's the leak investigation process?

1. **Confirm**: the heap graph **after each GC** (old gen) rises over many hours; don't look at peak usage.
2. **Prepare in advance**: always set `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps`.
3. **Collect**: `jcmd <pid> GC.class_histogram` twice, some time apart, to see which classes grow; `jcmd <pid> GC.heap_dump /tmp/h.hprof` (it pauses the JVM, so pull the instance from the load balancer first).
4. **Analyze** in Eclipse MAT: dominator tree, "Path to GC Roots", leak suspects.
5. **Fix and verify**: the post-GC heap graph flattens.

## 3. Who are the usual suspects?

- **A `static Map`** used as an unbounded cache.
- **`ThreadLocal`** without `remove()`.
- **Listeners** never unregistered.
- **Metric tags** with high cardinality (many distinct values such as userId).
- **Sessions** holding too much data.

## 4. Metaspace grows after every redeploy?

Each redeploy creates a new `WebappClassLoader`. If **any outside reference** remains, the old loader and all its classes can't be reclaimed:
- a JDBC driver registered in `DriverManager`;
- threads the app started and never stopped;
- `ThreadLocal`s on Tomcat's threads.

Check with `jcmd <pid> VM.classloader_stats`, Tomcat's "memory leak" warnings, and a heap dump filtered by `WebappClassLoader`.

## Summary

- Read the OOM message to know which area ran out.
- Leak: the post-GC heap rises over hours.
- Enable heap dumps on OOM in advance; analyze in MAT.
- Metaspace growing with redeploys: a classloader leak.

## Follow-up questions

- **Find a leak without dumping the whole heap?** JFR (`jcmd <pid> JFR.start`) with Old Object Sample.
- **Should you catch `OutOfMemoryError` and carry on?** No; let the process die and restart (`-XX:+ExitOnOutOfMemoryError`).
- **What's risky about heap dumps?** They contain sensitive data (tokens, PII); treat them like production data.
- **Trap:** "Raising `-Xmx` fixes OOM." With a leak it only delays the next crash.
