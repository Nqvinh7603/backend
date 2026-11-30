---
title: "How does synchronized work, and which object does it lock?"
level: junior
access: free
order: 210
subtopic: shared-state
tags: [synchronized, lock, monitor]
posts: [race-condition-volatile-deadlock, thread-va-concurrency-co-ban]
related: [java-race-condition, synchronized-vs-reentrantlock, volatile-happens-before]
---

## Short answer

Every Java object has a **monitor**; `synchronized` **acquires the monitor** before entering the block and **releases it on exit** (even on an exception). It gives you two things: **mutual exclusion** (one thread at a time) and **visibility** (changes made before releasing the lock are seen by the next thread that acquires it). **Instance methods lock `this`**, **static methods lock the `Class` object**, **blocks lock the object you pass**.

## 1. What does each form lock?

```java
class Counter {
    private final Object lock = new Object();
    private int n;
    synchronized void a() { n++; }                 // locks this
    static synchronized void b() { }               // locks Counter.class
    void c() { synchronized (lock) { n++; } }      // locks lock
}
```

Static and instance methods use **two different locks**, so they don't exclude each other.

## 2. Which object should you lock on?

- **A `private final Object`**: outside code can't accidentally lock the same object.
- **Don't lock** on `String` literals, `Integer`s (shared via pools/caches) or non-`final` fields (which can be replaced).
- **Reentrant**: a thread holding the monitor can enter another `synchronized` method of the same object.

## 3. How do you use `wait`/`notify`?

They live on `Object` because **they're tied to the object's monitor**.
- Call them **while holding the monitor**, or you get `IllegalMonitorStateException`.
- Always check the condition in a **`while` loop**: spurious wakeups happen, and another thread may have taken the condition.

```java
synchronized (lock) {
    while (queue.isEmpty()) lock.wait();
    return queue.poll();
}
```

New code usually uses a `BlockingQueue` or `Condition` instead.

## 4. Is `synchronized` slow?

- **Uncontended**: very cheap.
- **Heavily contended**: threads get parked and context-switched; that's the real cost.
- **Virtual threads**: on Java 21 they get pinned to the carrier while blocked in `synchronized`; JDK 24 ([JEP 491](https://openjdk.org/jeps/491)) removed this limitation.

## Summary

- `synchronized` = mutual exclusion + visibility.
- Instance methods lock `this`, static ones the `Class`, blocks the given object.
- Lock on a `private final Object`.
- `wait` in a `while` loop, while holding the monitor.

## Follow-up questions

- **Is the lock released on an exception?** Yes, the monitor is always released when leaving the block.
- **Do static and instance methods block each other?** No, they use different locks.
- **Trap:** "`synchronized` only solves two threads writing at once." It also guarantees visibility; unlocked reads may see stale values.
