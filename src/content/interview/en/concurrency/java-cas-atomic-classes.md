---
title: "What is CAS? How do the Atomic classes work, and how do they differ from volatile?"
level: mid
access: free
order: 230
subtopic: shared-state
tags: [cas, atomic, lock-free]
posts: [race-condition-volatile-deadlock]
related: [java-race-condition, volatile-happens-before, synchronized-vs-reentrantlock]
---

## Short answer

**CAS** (compare-and-swap) is **an atomic CPU instruction**: "if the current value equals what I expect, write the new value; otherwise report failure". `AtomicInteger`, `AtomicReference`... are built on **a `volatile` field + CAS in a retry loop**, so they have `volatile`'s **visibility** plus **atomic read-modify-write** **without locks**.

## 1. How does `incrementAndGet` work inside?

```java
int prev, next;
do {
    prev = value;                        // volatile read
    next = prev + 1;
} while (!compareAndSet(prev, next));    // retry on failure
```

## 2. How do atomics differ from `volatile`?

| Criterion | `volatile int` | `AtomicInteger` |
|---|---|---|
| Visibility | Yes | Yes |
| Single read/write | safe | safe |
| `count++` | **a race** | atomic `incrementAndGet()` |
| Functional updates | no | `updateAndGet`, `accumulateAndGet` |

The function passed to `updateAndGet` **must be side-effect free**, since it may run several times.

## 3. Is lock-free always faster?

- **Lock-free**: no thread is parked (put to sleep).
- **High contention**: many threads spin and retry, burning CPU; it can be worse than a good lock.
- **Hot counters**: `LongAdder` splits the counter into cells and sums them on read; far better throughput.

## 4. What is the ABA problem?

1. Thread A reads value `A`.
2. Thread B changes `A → B → A`.
3. Thread A's CAS **still succeeds**, even though the state changed in between.

- **For counters**: harmless.
- **Dangerous**: pointer-based lock-free structures (stacks, queues) when nodes are reused.
- **Fix**: `AtomicStampedReference` (with a version), or a new immutable object each time.
- In Java, the GC makes ABA rarer than in C/C++ because nodes aren't freed while still referenced.

## Summary

- CAS = compare then write, atomically, at the CPU level.
- Atomics = `volatile` + a CAS loop.
- `volatile` doesn't make `count++` safe; atomics do.
- High contention: `LongAdder`.
- ABA: use a version (`AtomicStampedReference`).

## Follow-up questions

- **Is DB optimistic locking related to CAS?** Same idea: `UPDATE ... WHERE version = ?`, retry on failure.
- **When not to use atomics?** When several variables must change together under one invariant: use a lock, or wrap them in an immutable object inside an `AtomicReference`.
- **Trap:** "Lock-free is always faster than locks." Under high contention a CAS loop can be worse than a good lock.
