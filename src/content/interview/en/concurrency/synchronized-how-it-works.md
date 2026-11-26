---
title: "How does synchronized work, and which object does it lock?"
level: junior
access: free
order: 30
tags: [synchronized, lock, monitor]
posts: [race-condition-volatile-deadlock, thread-va-concurrency-co-ban]
related: [java-race-condition, synchronized-vs-reentrantlock, volatile-happens-before]
---

## Short answer

Every Java object has a monitor; `synchronized` acquires it before entering the block and releases it on exit, including on exceptions. It gives you two things: mutual exclusion (one thread at a time) and visibility (writes made before releasing the lock are seen by the next thread that acquires it). An instance method locks `this`, a static method locks the `Class` object, and a block locks whatever object you pass.

## Deep dive

```java
class Counter {
  private final Object lock = new Object();
  private int n;
  synchronized void a() { n++; }          // locks this
  static synchronized void b() { }        // locks Counter.class
  void c() { synchronized (lock) { n++; } } // locks lock
}
```

- The lock is **reentrant**: a thread holding the monitor can enter another `synchronized` method on the same object.
- Static and instance methods use two different locks, so they don't exclude each other.
- Lock on a `private final Object` rather than `this` so outside code can't accidentally lock the same object.
- Never lock on `String` literals, boxed `Integer`s, or a non-`final` field that can be reassigned.

**wait/notify** live on `Object` because they belong to the object's monitor. You must hold the monitor (otherwise `IllegalMonitorStateException`) and always check the condition in a `while` loop because of spurious wakeups and other threads grabbing the condition first:

```java
synchronized (lock) {
  while (queue.isEmpty()) lock.wait();
  return queue.poll();
}
```

In modern code you'd normally use a `BlockingQueue` or `Condition` instead of hand-written wait/notify.

## Tips & follow-ups

- Follow-up: "Is synchronized slow?" → an uncontended lock is very cheap; the real cost is contention (threads parked, context switches).
- Java 21: a virtual thread blocking inside `synchronized` pins its carrier; JDK 24 (JEP 491) removed that limitation.
- **Common misconception:** `synchronized` only prevents "two threads writing at once". It also guarantees visibility; an unlocked read may see a stale value.
