---
title: "What does volatile guarantee? What are happens-before and safe publication?"
level: senior
access: pro
order: 260
subtopic: shared-state
tags: [jmm, volatile, happens-before]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-cas-atomic-classes, java-race-condition, false-sharing-cache-coherence-volatile]
---

## Short answer

**`volatile` guarantees visibility and ordering**: a write to a volatile variable is seen by every thread that reads it afterwards, and nothing is reordered across it. It **does not make compound operations** like `count++` atomic. **Happens-before** is the Java Memory Model (JMM) rule: if A happens-before B, **everything A wrote is visible in B**. Without that relationship, another thread may see stale values or a half-constructed object.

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

## Summary

- `volatile` = visibility + ordering, no atomicity.
- Happens-before decides who sees what.
- Transitivity: writes before a volatile write are visible too.
- Safe publication: static init, `volatile`/`final`, locks, concurrent collections.

## Follow-up questions

- **Why need the JMM when x86 orders memory fairly strongly?** The JIT also reorders and caches values in registers; a non-volatile `while (!stop)` loop may spin forever.
- **The simplest way to share safely?** Immutable objects: all fields `final`, `this` never escaping.
- **Trap:** "`volatile` can replace `synchronized`." Only when each operation is a single independent read or write.
