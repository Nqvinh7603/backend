---
title: "CPUs already have cache coherence, so why does Java still need volatile? What is false sharing?"
level: senior
access: pro
order: 240
subtopic: os-under-jvm
tags: [cpu-cache, volatile, memory-model, performance]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, java-high-cpu-hang-troubleshooting]
---

## Short answer

**Cache coherence** (the MESI protocol) only keeps **one cache line** consistent once a value **has actually been written to the cache**. It doesn't stop the JIT from keeping a variable in a register, doesn't stop instruction reordering, and doesn't stop the store buffer from delaying writes. **`volatile` is a Java Memory Model contract** about visibility and ordering. **False sharing** is two threads writing different variables that **share one 64-byte cache line**, so the line bounces between cores.

## 1. What breaks without `volatile`?

```java
class Worker {
    private boolean running = true;               // missing volatile
    void run() { while (running) { work(); } }    // the JIT may hoist this to while(true)
    void stop() { running = false; }
}
```

The JIT may **read `running` once and loop forever**. CPU coherence can't help because the value is never read again.

## 2. What does `volatile` guarantee?

- **Visibility**: every read sees the latest write.
- **Ordering**: no reordering across it; it creates a **happens-before** relationship.
- **Safe publication**: writes before it (e.g. object initialization) become visible together; key for double-checked locking.
- **Not** atomicity: `count++` still needs `AtomicLong` or `LongAdder`.

## 3. What does false sharing look like?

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

## 4. When does it matter?

Only in **extremely hot concurrent code**: shared counters, ring buffers (LMAX Disruptor), lock-free queues, metrics written millions of times per second. In CRUD services I/O dominates; use a profiler (cache misses via `perf`) before padding.

## Summary

- Coherence handles cache lines; `volatile` handles the JIT, reordering, the store buffer.
- `volatile` = visibility + ordering, no atomicity.
- False sharing: different variables, the same 64 bytes.
- Fix with padding, `@Contended`, `LongAdder`; only when a profiler shows it.

## Follow-up questions

- **`LongAdder` vs `AtomicLong`?** Less CAS contention with many writers; in exchange `sum()` is more expensive to read.
- **Why does a missing-`volatile` bug work fine on a dev machine?** x86 has a fairly strong memory model (TSO); the bug may only show on ARM (Graviton, Apple Silicon).
- **Trap:** "`volatile` means don't use the CPU cache." It is an ordering and visibility constraint implemented with memory barriers; data still goes through the cache.
