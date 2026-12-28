---
title: "How does synchronized work, and which object does it lock?"
level: junior
access: pro
order: 220
subtopic: shared-state
tags: [synchronized, lock, monitor]
posts: [race-condition-volatile-deadlock, thread-va-concurrency-co-ban]
related: [java-race-condition, synchronized-vs-reentrantlock, volatile-happens-before]
quiz:
  question: "A class has `synchronized void a()` and `static synchronized void b()`. Thread 1 is inside `a()` and thread 2 calls `b()`. Is thread 2 blocked?"
  options:
    - "No: `a()` locks `this`, `b()` locks the `Class` object; different locks"
    - "Yes: all `synchronized` methods of a class share one lock"
    - "Yes: a static method always waits for instance methods to finish"
    - "Yes, but only when both threads run on the same core"
  answer: 0
  why: "An instance method locks `this` and a static method locks the `Class` object; two different monitors, so they do not block each other. That is also a trap when both modify the same static field."
  wrong:
    - "Locks belong to objects, not to the class: two different instances do not even block each other in `a()`."
    - "There is no waiting order between static and instance methods. Blocking depends only on sharing a monitor."
    - "A lock is about which thread owns the monitor, not about which core a thread runs on."
---

## Short answer

Every Java object has a monitor, which is a lock. `synchronized` takes it on entry and releases it on exit, even on an exception. The next thread to enter sees everything the previous one changed.

```mermaid
flowchart TD
  T["Thread enters synchronized"] --> M{"Monitor free?"}
  M -->|"no"| B["BLOCKED, waits"]
  B --> M
  M -->|"yes"| R["Take monitor, run code"]
  R -->|"exit or exception"| U["Release monitor<br/>next thread sees changes"]
```

**3 points to say:**

1. Instance methods lock `this`, static ones lock the `Class`.
2. Lock on a `private final Object`.
3. Always `wait` inside a `while` loop.

## 1. Thread 1 is inside `a()`, and thread 2 still gets into `b()`

A lock belongs to an object, so to know whether two threads block each other, look at which object each one locks:

| Form | Locks on |
|---|---|
| `synchronized void a()` | `this` |
| `static synchronized void b()` | the `Class` object |
| `synchronized (lock) { }` | `lock` |

`a()` locks the instance and `b()` locks the `Class` object. Those are two locks, so both can run at once. If both change the same `static` field, that field is effectively unprotected. Two different instances calling `a()` don't block each other either.

## 2. Outside code can hold your lock

If you lock on `this`, anyone with a reference can write `synchronized (service) { ... }`, and your methods wait for as long as they hold it. Declare `private final Object lock = new Object()` and lock on that, and only code in the class can reach it.

## 3. Waiting on an empty queue

A consumer holds the lock and finds the queue empty. It has to let go of the lock before another thread can add anything, and that is what `wait()` does.

```java
synchronized (lock) {
    while (queue.isEmpty()) lock.wait();   // releases the lock while waiting, rechecks on wake
    return queue.poll();
}
```

It is a `while` because another thread may have taken the item by the time this one wakes. With an `if`, `poll()` would return `null`.

## Follow-up questions

- **Is `synchronized` slow?** With no competition it's very cheap. Worry when many threads wait for one lock.
- **Can a thread re-enter a lock it holds?** Yes, `synchronized` is reentrant.
- **Trap:** Putting `synchronized` on the writing methods and leaving the reading ones bare. A reader that never takes the lock may see an old value.
