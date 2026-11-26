---
title: "What is CAS? How do the Atomic classes work, and how do they differ from volatile?"
level: mid
access: free
order: 70
tags: [cas, atomic, lock-free]
posts: [race-condition-volatile-deadlock]
related: [java-race-condition, volatile-happens-before, synchronized-vs-reentrantlock]
---

## Short answer

CAS (compare-and-swap) is an atomic CPU instruction: "if the current value equals what I expect, write the new value, otherwise report failure". `AtomicInteger`, `AtomicReference` and friends are built on a `volatile` field plus CAS in a retry loop, so they get the visibility of `volatile` and atomic read-modify-write operations without a lock.

## Deep dive

```java
// essentially what incrementAndGet does
int prev, next;
do {
  prev = value;            // volatile read
  next = prev + 1;
} while (!compareAndSet(prev, next)); // retry on failure
```

- A `volatile int` only guarantees single reads/writes are visible; `count++` on it is still a race. Atomics add `incrementAndGet`, `updateAndGet`, `accumulateAndGet`.
- **Lock-free** means no thread gets parked; but under heavy contention many threads spin and retry, burning CPU. `LongAdder` (spreading the counter across cells and summing on read) gives much better throughput there.
- The function passed to `updateAndGet` must be side-effect free because it may run several times.

**The ABA problem**: thread A reads `A`, thread B changes `A → B → A`, and A's CAS still succeeds even though the state changed in between. For counters it's harmless. It matters for pointer-based lock-free structures (stacks, queues) when nodes are reused. Fixes: `AtomicStampedReference` (adds a version) or swapping in fresh immutable objects instead of reusing them. In Java, GC makes ABA rarer than in C/C++ because nodes aren't freed while still referenced.

## Tips & follow-ups

- Follow-up: "Is optimistic locking in a database related to CAS?" → same idea: `UPDATE ... WHERE version = ?`, retry on failure.
- When not to use atomics: several variables must change together under one invariant → use a lock, or wrap them in an immutable object inside an `AtomicReference`.
- **Common misconception:** lock-free is always faster than locking. Under heavy contention a CAS loop can be worse than a good lock.
