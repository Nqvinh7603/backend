---
title: "The heap has free space but you still get OutOfMemoryError: what could it be? How do you chase a production memory leak?"
level: senior
access: pro
order: 310
subtopic: production-troubleshooting
tags: [oom, memory-leak, troubleshooting, metaspace]
posts: [garbage-collector-g1-zgc-va-oom, jvm-vung-nho-va-classloader]
related: [java-gc-reachability-generations-references, g1-vs-zgc-gc-tuning, jvm-class-loading-parent-delegation]
quiz:
  question: "Each redeploy on the same Tomcat grows metaspace until `OutOfMemoryError: Metaspace`, even though the heap has room. What do you suspect first?"
  options:
    - "A classloader leak: the old loader is still held, so classes never unload"
    - "The heap is too small for the new app; raising `-Xmx` fixes it"
    - "The string pool fills up because every deploy loads many strings"
    - "A thread recursing too deeply while the app restarts"
  answer: 0
  why: "Metaspace holds class metadata outside the heap, so raising `-Xmx` does not help. Growth per redeploy signals an old classloader still being held (a thread, a `ThreadLocal`, a JDBC driver)."
---

## Short answer

`OutOfMemoryError` **isn't only "heap full"**: its message tells you **which area ran out**, such as **metaspace, direct memory, the thread limit**; even with free heap, **humongous objects/fragmentation** can cause it. For a suspected leak, **confirm it with the post-GC heap trend**, take a **heap dump**, and inspect the **dominator tree** and the **path to GC roots**.

```mermaid
flowchart TD
  A["Post-GC heap<br/>rises over hours"] --> B["class_histogram<br/>twice, compare growth"]
  B --> C["Pull from LB<br/>GC.heap_dump"]
  C --> D["MAT: dominator tree<br/>path to GC roots"]
  D --> E["Fix, post-GC heap<br/>goes flat"]
```

**3 points to say:**

1. Read the **OOM message** to see which area ran out: heap, metaspace, direct buffer, native thread.
2. A leak = **post-GC heap rising** over hours; always enable **`-XX:+HeapDumpOnOutOfMemoryError`** and analyze with **MAT**.
3. **Metaspace** growing with every redeploy means a **classloader leak**.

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

## Follow-up questions

- **Find a leak without dumping the whole heap?** JFR (`jcmd <pid> JFR.start`) with Old Object Sample.
- **Should you catch `OutOfMemoryError` and carry on?** No; let the process die and restart (`-XX:+ExitOnOutOfMemoryError`).
- **What's risky about heap dumps?** They contain sensitive data (tokens, PII); treat them like production data.
- **Trap:** "Raising `-Xmx` fixes OOM." With a leak it only delays the next crash.
