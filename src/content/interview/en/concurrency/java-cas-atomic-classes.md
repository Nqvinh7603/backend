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

**CAS** (compare-and-swap) is **an atomic CPU instruction**: "if the value is still the old one, write the new one, otherwise report failure". **`Atomic*`** classes retry CAS to increment and decrement **without locks**.

```mermaid
flowchart TD
  R["Read current value v"] --> N["Compute next = v + 1"]
  N --> C{"CAS: still equals v?"}
  C -->|"yes"| W["Write next, done"]
  C -->|"no, another thread wrote"| R
```

**3 points to say:**

1. `volatile` does not make `count++` safe.
2. Under heavy contention use `LongAdder`.
3. ABA: a value changes and changes back.

## 1. How does `incrementAndGet` work?

Like editing a shared whiteboard: read the current number, add one, write it only if nobody changed it while you worked; if someone did, read again and retry.

```java
AtomicInteger count = new AtomicInteger();
count.incrementAndGet();                  // atomic, no lock
volatile int raw; raw++;                  // still races: read–add–write is three steps
```

## 2. How does Atomic differ from `volatile`?

| | `volatile` | `AtomicInteger` |
|---|---|---|
| Sees the latest value | yes | yes |
| Atomic read–modify–write | no | yes |

## 3. What is the ABA problem?

The value goes A → B → A while you work; CAS sees A and thinks nobody changed it. Fix it with a version: `AtomicStampedReference`.

## Follow-up questions

- **Is lock-free always faster?** No, under heavy contention CAS retries a lot.
- **How is `LongAdder` different?** It splits the counter into cells per thread and sums them on read.
- **Trap:** "Mark it `volatile` and `count++` is safe." `volatile` only gives visibility; two threads can still lose increments.
