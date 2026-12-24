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

`OutOfMemoryError` **isn't only a full heap**: the message says **which area ran out**. For a leak, check if **the heap after GC keeps growing**, then take a **heap dump** to see who holds the objects.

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

## 1. What does each OOM message mean?

Like dashboard lights in a car: the oil light differs from the temperature light, so read which one is on.

| Message | Usual cause |
|---|---|
| `Java heap space` | heap full of live objects |
| `Metaspace` | old classes never released (redeploys) |
| `Cannot reserve ... bytes of direct buffer memory` | off-heap buffers (Netty) over the limit |
| `unable to create native thread` | too many threads |

## 2. How do you investigate a leak?

1. **Confirm**: the heap **right after each GC** grows over hours.
2. **Turn on** `-XX:+HeapDumpOnOutOfMemoryError` in advance.
3. **Take a dump**: `jcmd <pid> GC.heap_dump /tmp/h.hprof` (it pauses; pull the instance from the load balancer first).
4. **Open it in Eclipse MAT**: see which objects take the most and their path to a GC root.

Usual suspects: an unbounded `static Map` cache, `ThreadLocal` without `remove()`, listeners never removed.

## 3. Metaspace grows after every redeploy?

Each redeploy creates a new classloader. If anything outside still holds a reference (a JDBC driver, a thread the app started, a `ThreadLocal`), the old classloader and all its classes **are never reclaimed**.

## Follow-up questions

- **Catch `OutOfMemoryError` and keep going?** No; let the process die and restart (`-XX:+ExitOnOutOfMemoryError`).
- **Risks of a heap dump?** It contains sensitive data (tokens, personal data); treat it as production data.
- **Trap:** "Raising `-Xmx` fixes OOM." With a leak it only delays the next crash.
