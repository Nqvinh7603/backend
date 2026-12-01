---
title: "CPUs already have cache coherence, so why does Java still need volatile? What is false sharing?"
level: senior
access: pro
order: 270
subtopic: shared-state
tags: [cpu-cache, volatile, memory-model, performance]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, java-high-cpu-hang-troubleshooting, volatile-happens-before]
quiz:
  question: "Two threads each increment only their own `long` field, but the two fields sit next to each other in one object. The benchmark is unexpectedly slow. Most likely cause?"
  options:
    - "A race condition: the threads overwrite each other's values"
    - "Missing `volatile`, so the JIT keeps the fields in registers"
    - "The threads contend for the monitor of the owning object"
    - "False sharing: both fields share one 64-byte cache line"
  answer: 3
  why: "The variables are different but share a cache line, so every write bounces the line between cores. There is no race since each thread writes its own field, and no lock is involved; fix with padding, `@Contended` or `LongAdder`."
---

## Short answer

**Cache coherence** (MESI) only keeps a **cache line that has actually been written** consistent; it does not stop the **JIT from keeping a variable in a register**, **instruction reordering**, or the **store buffer** delaying writes, so you still need **`volatile`** from the Java Memory Model. **False sharing** is two threads writing different variables that **share one 64-byte cache line**.

```mermaid
flowchart TD
  C1["Core 1 writes a"] -->|"invalidate"| L["64-byte cache line<br/>holds a and b"]
  C2["Core 2 writes b"] -->|"invalidate"| L
  L --> P["Line bounces<br/>between cores"]
  P -->|"fix"| F["Padding, @Contended,<br/>LongAdder"]
```

**3 points to say:**

1. Coherence handles the **cache line**; **`volatile`** handles the **JIT, reordering, store buffer**, i.e. visibility and ordering under the Java Memory Model.
2. **False sharing**: two different variables in the same **64 bytes**; every write bounces the line to the other core, slow even though no data is shared.
3. Fix with **padding**, **`@Contended`** or **`LongAdder`**, but **only when a profiler points to it**.

## 1. What breaks without `volatile`?

```java
class Worker {
    private boolean running = true;               // missing volatile
    void run() { while (running) { work(); } }    // the JIT may hoist this to while(true)
    void stop() { running = false; }
}
```

The JIT may **read `running` once and loop forever**. CPU coherence can't help because the value is never read again. With `volatile`, every read sees the latest write; what `volatile` guarantees (and that it gives no atomicity) is in [What does volatile guarantee](/en/interview/concurrency/volatile-happens-before/).

## 2. What does false sharing look like?

```java
class Counters {
    volatile long a;   // written by thread 1
    volatile long b;   // written by thread 2, same cache line as a
}
```

On every write a core must **take exclusive ownership of the whole line**, invalidating the other core's copy. Benchmarks often get several times slower even though the logic shares nothing.

Fixes:
- **Padding** to put the two variables on separate lines.
- **`@jdk.internal.vm.annotation.Contended`** (needs `-XX:-RestrictContended`).
- **`LongAdder`**: splits the counter into several padded cells.

## 3. When does it matter?

Only in **extremely hot concurrent code**: shared counters, ring buffers (LMAX Disruptor), lock-free queues, metrics written millions of times per second. In CRUD services I/O dominates; use a profiler (cache misses via `perf`) before padding.

## Follow-up questions

- **`LongAdder` vs `AtomicLong`?** Less CAS contention with many writers; in exchange `sum()` is more expensive to read.
- **Why does a missing-`volatile` bug work fine on a dev machine?** x86 has a fairly strong memory model (TSO); the bug may only show on ARM (Graviton, Apple Silicon).
- **Trap:** "`volatile` means don't use the CPU cache." It is an ordering and visibility constraint implemented with memory barriers; data still goes through the cache.
