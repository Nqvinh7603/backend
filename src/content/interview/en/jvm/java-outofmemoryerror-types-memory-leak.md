---
status: hidden
title: "The heap has free space but you still get OutOfMemoryError: what could it be? How do you chase a production memory leak?"
level: senior
access: pro
order: 340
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
  wrong:
    - "Metaspace is outside the heap, so `-Xmx` does not touch it, and the heap has room anyway."
    - "The string pool lives in the heap; filling it would give `Java heap space`, not `Metaspace`."
    - "Deep recursion causes `StackOverflowError` on a thread's stack; it does not grow metaspace on each deploy."
---

## Short answer

The JVM has several areas outside the heap, so read the error message to see which one ran out. For a suspected leak, check the heap after GC, then take a heap dump to see who holds the objects.

```mermaid
flowchart TD
  A["Post-GC heap<br/>rises over hours"] --> B["class_histogram<br/>twice, compare growth"]
  B --> C["Pull from LB<br/>GC.heap_dump"]
  C --> D["MAT: dominator tree<br/>path to GC roots"]
  D --> E["Fix, post-GC heap<br/>goes flat"]
```




**3 points to say:**

1. Read the message to see which area ran out.
2. Leak: heap after GC keeps growing.
3. Metaspace growing per redeploy: classloader leak.

## 1. Types of `OutOfMemoryError` and their causes

The chart says the heap is only 40% used, yet the app died with `OutOfMemoryError`. Leave `-Xmx` alone for now and read what follows the colon:

| Message | Usual cause |
|---|---|
| `Java heap space` | heap full of live objects |
| `Metaspace` | old classes never released (redeploys) |
| `Cannot reserve ... bytes of direct buffer memory` | off-heap buffers (Netty) over the limit |
| `unable to create native thread` | too many threads |

The last three can happen with heap to spare.

## 2. Steps to find a memory leak with a heap dump

1. Watch the heap right after each GC for a few hours. If it keeps growing, suspect a leak.
2. Run `jcmd <pid> GC.class_histogram` twice, some time apart, and see which classes grew.
3. Pull the instance from the load balancer before running `jcmd <pid> GC.heap_dump /tmp/h.hprof`, because it pauses the app.
4. Open the file in Eclipse MAT and go from the objects taking the most space back to a GC root.

That path often ends at an unbounded `static Map` or a `ThreadLocal` without `remove()`. With `-XX:+HeapDumpOnOutOfMemoryError` already on, you get a dump from the very first crash.

## 3. Classloader leaks fill Metaspace on redeploy

On each redeploy Tomcat creates a new classloader. The old classes unload only when their whole classloader is collected. A JDBC driver still registered, a thread the app started and never stopped, or a `ThreadLocal` that still has a value is enough to keep it.

## Follow-up questions

- **Catch `OutOfMemoryError` and keep going?** No; let the process die and restart (`-XX:+ExitOnOutOfMemoryError`).
- **Risks of a heap dump?** It contains sensitive data (tokens, personal data); treat it as production data.
- **Trap:** Raising `-Xmx` on a leaking app only postpones the crash, and the heap dump you get then is bigger and harder to open.
