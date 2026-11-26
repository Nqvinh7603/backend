---
title: "What does volatile guarantee? What are happens-before and safe publication?"
level: senior
access: pro
order: 140
tags: [jmm, volatile, happens-before]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-cas-atomic-classes, java-race-condition]
---

## Short answer

`volatile` guarantees visibility and ordering: a write to a volatile variable is seen by every subsequent read from any thread, and operations aren't reordered across it. It does not make compound operations like `count++` atomic. Happens-before is the Java Memory Model rule: if A happens-before B, everything A wrote is visible to B. Without that relationship another thread may see stale values or a half-constructed object.

## Deep dive

Key happens-before edges:
- Within one thread: program order.
- Releasing a monitor → later acquiring the same monitor.
- Writing a `volatile` → later reading the same variable.
- `Thread.start()` → everything in the new thread; everything in a thread → `join()` returning.
- Putting into a concurrent collection (`ConcurrentHashMap`, `BlockingQueue`) → taking it out; a `Future` completing → `get()`.

The relation is transitive, so plain writes made before a volatile write are visible too:

```java
int data; volatile boolean ready;
// Thread A
data = 42; ready = true;
// Thread B
if (ready) assert data == 42; // holds thanks to happens-before
```

Use `volatile` for stop flags, single-writer/many-reader values, and double-checked locking (the instance field must be `volatile`, or another thread can see the reference before the constructor finishes).

**Safe publication**: sharing an object with another thread so that it sees the object fully initialized. Safe ways: a static initializer, assigning to a `volatile` or `final` field, handing it over through a lock or a concurrent collection. `final` fields have a special guarantee: once the constructor finishes, other threads see the correct values of final fields, provided `this` didn't escape during construction (registering listeners or starting threads in the constructor).

## Tips & follow-ups

- Follow-up: "Why do we need the JMM when x86 is fairly strongly ordered?" → the JIT also reorders and caches values in registers; a non-volatile `while (!stop)` loop can spin forever.
- Immutable objects (all fields `final`, no escaping `this`) are the simplest way to share safely.
- **Common misconception:** volatile can replace synchronized. Only when every operation is a single independent read or write.
