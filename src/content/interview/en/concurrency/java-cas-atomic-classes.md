---
title: "What is CAS? How do the Atomic classes work, and how do they differ from volatile?"
level: mid
access: free
order: 230
subtopic: shared-state
tags: [cas, atomic, lock-free]
posts: [race-condition-volatile-deadlock]
related: [java-race-condition, volatile-happens-before, synchronized-vs-reentrantlock]
quiz:
  question: "A field `volatile int count`; two threads each call `count++` 1000 times. What is the final value?"
  options:
    - "Always 2000, since `volatile` shows every thread the latest value"
    - "Possibly below 2000; you need `AtomicInteger.incrementAndGet()`"
    - "Always 2000, since `count++` on an `int` is one atomic CPU instruction"
    - "A `ConcurrentModificationException` when both threads write"
  answer: 1
  why: "`volatile` only gives visibility; `count++` is still read–add–write, so increments can be lost. Atomic classes use a CAS loop so the whole read-modify-write is atomic."
---

## Short answer

**CAS** (compare-and-swap) is an **atomic CPU instruction**: "if the value equals what I expect, write the new one, otherwise report failure". `Atomic*` classes = **a `volatile` field + a CAS retry loop**, so they give visibility plus **atomic read-modify-write** **without a lock**.

```mermaid
flowchart TD
  R["Read current value v"] --> N["Compute next = v + 1"]
  N --> C{"CAS: still equals v?"}
  C -->|"yes"| W["Write next, done"]
  C -->|"no, another thread wrote"| R
```

**3 points to say:**

1. **`volatile`** only gives visibility, **`count++` still races**; `AtomicInteger.incrementAndGet()` is atomic.
2. Lock-free is not always faster: under **high contention** CAS retries a lot, so counters should use **`LongAdder`**.
3. **ABA**: the value changes A → B → A and CAS cannot tell; fix it with a version (**`AtomicStampedReference`**).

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

## Follow-up questions

- **Is DB optimistic locking related to CAS?** Same idea: `UPDATE ... WHERE version = ?`, retry on failure.
- **When not to use atomics?** When several variables must change together under one invariant: use a lock, or wrap them in an immutable object inside an `AtomicReference`.
- **Trap:** "Lock-free is always faster than locks." Under high contention a CAS loop can be worse than a good lock.
