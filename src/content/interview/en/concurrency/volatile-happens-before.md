---
title: "What does volatile guarantee? What are happens-before and safe publication?"
level: senior
access: pro
order: 260
subtopic: shared-state
tags: [jmm, volatile, happens-before]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-cas-atomic-classes, java-race-condition, false-sharing-cache-coherence-volatile]
quiz:
  question: "Thread A writes `data = 42` (a plain field), then writes `volatile boolean ready = true`. Thread B sees `ready == true`, then reads `data`. What does B see?"
  options:
    - "Definitely 42, thanks to happens-before being transitive via the volatile"
    - "Possibly 0, because `data` is not marked `volatile`"
    - "Either 0 or 42, depending on whether the CPU has cache coherence"
    - "A runtime error for reading a plain field right after a volatile one"
  answer: 0
  why: "Everything written before a volatile write happens-before the volatile read that sees it, and the relation is transitive, so B sees 42. You do not need every field to be volatile."
---

## Short answer

**`volatile` guarantees visibility and ordering**, but **not atomicity** for `count++`. **Happens-before** is the JMM rule: if A happens-before B, **everything A wrote is visible to B**.

```mermaid
flowchart TD
  A1["Thread A: data = 42"] --> A2["Thread A: ready = true<br/>volatile write"]
  A2 -->|"happens-before"| B1["Thread B reads ready == true"]
  B1 --> B2["Thread B sees data == 42"]
```

**3 points to say:**

1. **`volatile`** = **visibility + ordering**, **not atomicity**: `count++` on a volatile still races.
2. **Happens-before** decides who sees what; thanks to **transitivity**, plain fields written before the volatile write are also visible.
3. **Safe publication**: static init, a `volatile`/`final` field, a lock, or a concurrent collection; without it another thread may see a **half-constructed object**.

## 1. Which happens-before relationships matter?

- **Within one thread**: program order.
- **Monitors**: releasing a monitor → later acquiring the same monitor.
- **`volatile`**: a write → later reads of the same variable.
- **Threads**: `Thread.start()` → everything in the new thread; everything in a thread → `join()` returning.
- **Concurrent collections, Futures**: putting into a `ConcurrentHashMap`/`BlockingQueue` → taking out; a `Future` completing → `get()`.

## 2. How does transitivity help?

Plain field writes made **before** a volatile write are visible too:

```java
int data; volatile boolean ready;
// Thread A
data = 42; ready = true;
// Thread B
if (ready) assert data == 42;   // holds thanks to happens-before
```

## 3. When do you use `volatile`?

- **Stop flags**: `while (!stop)`.
- **One writer, many readers**.
- **Double-checked locking**: the instance field must be `volatile`, or another thread may see the reference before the constructor finishes.

## 4. What is safe publication?

Sharing an object with another thread so that thread **sees it fully constructed**. Safe ways:
- initialize it in a **static initializer**;
- assign it to a **`volatile`** or **`final`** field;
- hand it over through a **lock** or a **concurrent collection**.

**`final` fields** have their own guarantee: once the constructor finishes, other threads see the correct values, **as long as `this` doesn't escape the constructor** (registering listeners, starting threads in the constructor).

## Follow-up questions

- **Why need the JMM when x86 orders memory fairly strongly?** The JIT also reorders and caches values in registers; a non-volatile `while (!stop)` loop may spin forever.
- **The simplest way to share safely?** Immutable objects: all fields `final`, `this` never escaping.
- **Trap:** "`volatile` can replace `synchronized`." Only when each operation is a single independent read or write.
