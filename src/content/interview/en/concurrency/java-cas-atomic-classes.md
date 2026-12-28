---
title: "What is CAS? How do the Atomic classes work, and how do they differ from volatile?"
level: mid
access: pro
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
  wrong:
    - "Seeing the latest value is not enough: two threads both read 5 and both write 6, losing one increment."
    - "`count++` on a field is three steps: read, add, write. Another thread can slip in between them."
    - "That exception comes from modifying a collection while iterating it. Lost field updates are silent and throw nothing."
---

## Short answer

CAS (compare-and-swap) is an atomic CPU instruction: if the old value is still there, write the new one, otherwise report failure. The `Atomic*` classes build on it to update without locks.

```mermaid
flowchart TD
  R["Read current value v"] --> N["Compute next = v + 1"]
  N --> C{"CAS: still equals v?"}
  C -->|"yes"| W["Write next, done"]
  C -->|"no, another thread wrote"| R
```

**3 points to say:**

1. `volatile` does not make `count++` safe.
2. When many threads compete, use `LongAdder`.
3. ABA: a value changes and changes back.

## 1. How `AtomicInteger` increments with CAS

`incrementAndGet()` reads 5, computes 6, and asks the CPU to write 6 on the condition that the memory still holds 5. If another thread has just written 6, the CAS fails. It reads again, gets 6, and tries to write 7. No increment is lost, and no thread goes to sleep waiting for a lock.

```java
AtomicInteger count = new AtomicInteger();
count.incrementAndGet();                  // atomic, no lock

volatile int raw;                         // field
raw++;                                    // still races: read, add, write are three steps
```

## 2. When to use `volatile` and when Atomic

The `raw++` above does read the latest value, but if two threads both read 5, both write 6. `volatile` can't prevent that.

For a `running` flag that one thread flips and others only read, `volatile` is enough. When the new value is computed from the old one, use `Atomic*`, which also gives you the visibility of `volatile`.

## 3. The ABA problem and `AtomicStampedReference`

CAS only compares values. Thread 1 reads A and gets paused; meanwhile thread 2 changes A to B and back to A. Thread 1 resumes and its CAS still succeeds.

A counter doesn't care. A lock-free stack or list that reuses old nodes can end up linked wrongly. In that case use `AtomicStampedReference`, which also compares a version number that goes up on every change.

## Follow-up questions

- **Is lock-free always faster?** No. When many threads write one variable, CAS keeps failing and burns CPU on retries.
- **How is `LongAdder` different?** It splits the counter into several cells for threads to write and adds them up only on read. It suits metrics.
- **Trap:** Two `AtomicInteger` fields updated one after the other can still be seen out of step. CAS protects one variable; if both must match, use a lock.
