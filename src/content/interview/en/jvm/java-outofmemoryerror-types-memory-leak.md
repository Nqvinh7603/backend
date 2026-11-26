---
title: "The heap has free space but you still get OutOfMemoryError: what could it be? How do you chase a production memory leak?"
level: senior
access: pro
order: 80
tags: [oom, memory-leak, troubleshooting, metaspace]
posts: [garbage-collector-g1-zgc-va-oom, jvm-vung-nho-va-classloader]
related: [java-gc-reachability-generations-references, g1-vs-zgc-gc-tuning, jvm-class-loading-parent-delegation]
---

## Short answer

`OutOfMemoryError` isn't only a full heap; the message tells you which area ran out: `Java heap space`, `GC overhead limit exceeded` (over 98% of time spent in GC while reclaiming under 2% of the heap), `Metaspace`, `Direct buffer memory`, `unable to create native thread`, `Requested array size exceeds VM limit`. With free heap, it's usually metaspace, direct memory, thread limits, or humongous allocations/fragmentation. For a suspected leak: confirm via the post-GC heap trend, take a heap dump, analyse the dominator tree, find the path to a GC root, then fix and verify.

## Deep dive

| Message | Typical cause |
|---|---|
| `Metaspace` | classloader leak: Tomcat redeploys, unbounded dynamic class generation (CGLIB, Groovy) |
| `Direct buffer memory` | `ByteBuffer.allocateDirect`, Netty pools, exceeding `-XX:MaxDirectMemorySize` |
| `unable to create native thread` | too many threads, `ulimit -u`, no native RAM left for stacks |
| `GC overhead limit exceeded` | heap nearly full of live objects; the app does little but GC |

### Leak investigation, in order
1. Confirm: the heap **after each GC** (old gen) creeps up over hours; peak usage alone proves nothing.
2. Prepare: always run with `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps`.
3. Collect: `jcmd <pid> GC.class_histogram` twice, some time apart, to see which classes grow; `jcmd <pid> GC.heap_dump /tmp/h.hprof` (it pauses the JVM, so pull the instance from the load balancer first).
4. Analyse in Eclipse MAT: dominator tree, "Path to GC Roots", leak suspects.
5. Usual suspects: an unbounded `static Map` cache, `ThreadLocal` without `remove()`, listeners never unregistered, high-cardinality metric tags, bloated sessions.

### Metaspace grows after every redeploy
Each redeploy creates a new `WebappClassLoader`; if anything outside still references it (a JDBC driver registered in `DriverManager`, an app-created thread never stopped, a `ThreadLocal` on a Tomcat thread), the old loader and all its classes can't be reclaimed. Check with `jcmd <pid> VM.classloader_stats`, Tomcat's "memory leak" warnings in the log, and a heap dump filtered by `WebappClassLoader`.

## Tips & follow-ups

- Bonus points: JFR (`jcmd <pid> JFR.start`) with Old Object Sample finds leaks without dumping the whole heap.
- Don't catch `OutOfMemoryError` to carry on; let the process die and restart (`-XX:+ExitOnOutOfMemoryError`).
- Heap dumps may contain sensitive data (tokens, PII); treat them as production data.
- **Common misconception:** raising `-Xmx` fixes OOM. With a leak it only delays the next crash.
