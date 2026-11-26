---
title: "CPUs already have cache coherence, so why does Java still need volatile? What is false sharing?"
level: senior
access: pro
order: 120
tags: [cpu-cache, volatile, memory-model, performance]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, java-high-cpu-hang-troubleshooting]
---

## Short answer

Cache coherence (the MESI protocol) only guarantees that cores agree on **a cache line** once a value has actually been written to cache. It doesn't stop the compiler/JIT from keeping a variable in a register, doesn't stop instruction reordering, and doesn't stop the CPU's store buffer from delaying writes. `volatile` is a Java Memory Model contract: every read/write goes to memory, nothing is reordered across it, and it establishes happens-before. False sharing is when two threads write two different variables that sit on the same 64-byte cache line, so the line ping-pongs between cores and performance collapses even though the logic shares nothing.

## Deep dive

```java
class Worker {
    private boolean running = true;           // missing volatile
    void run() { while (running) { work(); } } // JIT may hoist it: while(true)
    void stop() { running = false; }
}
```
Without `volatile`, the JIT may read `running` once and loop forever; CPU coherence can't help because the value is never re-read from cache. `volatile` also makes earlier writes (e.g. object initialisation) visible together, which matters for double-checked locking.

### False sharing
```java
class Counters {
    volatile long a;    // written by thread 1
    volatile long b;    // written by thread 2, same cache line as a
}
```
Each write requires exclusive ownership of the whole line, invalidating the other core's copy. Benchmarks often slow down several times. Fixes: padding to separate lines, `@jdk.internal.vm.annotation.Contended` (needs `-XX:-RestrictContended`), or `LongAdder`, which spreads a counter over padded cells.

### When to care
Only in extremely hot concurrent code: shared counters, ring buffers (LMAX Disruptor), lock-free queues, metrics written millions of times per second. In a typical CRUD service I/O dominates; profile first (cache misses via `perf`) before padding anything.

## Tips & follow-ups

- Bonus points: `volatile` gives visibility and ordering but not atomicity; `count++` still needs `AtomicLong` or `LongAdder`.
- Follow-up: "`LongAdder` vs `AtomicLong`?" → less CAS contention with many writers, but `sum()` is more expensive to read.
- x86 has a fairly strong memory model (TSO), so missing-`volatile` bugs may only show up on ARM (Graviton, Apple Silicon).
- **Common misconception:** `volatile` means "don't use the CPU cache". It's an ordering and visibility constraint implemented with memory barriers; data still flows through the cache.
