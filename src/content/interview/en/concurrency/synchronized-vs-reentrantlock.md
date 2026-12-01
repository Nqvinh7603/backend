---
title: "How do synchronized and ReentrantLock differ? When would you use ReadWriteLock or StampedLock?"
level: mid
access: free
order: 240
subtopic: shared-state
tags: [lock, reentrantlock, synchronized]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-deadlock-livelock-starvation, java-virtual-threads]
---

## Short answer

Both are **reentrant locks** with **the same visibility semantics**. **`synchronized`** is concise, releases automatically, and is enough for most cases; **`ReentrantLock`** adds **`tryLock` with timeout, `lockInterruptibly`, fairness, several `Condition`s**, at the cost of **calling `unlock()` yourself**.

```mermaid
flowchart TD
  Q["Need to guard shared data"] --> R{"Mostly reads, few writes?"}
  R -->|"yes"| W["ReadWriteLock<br/>or StampedLock"]
  R -->|"no"| A{"Need timeout, interrupt, fairness?"}
  A -->|"no"| S["synchronized"]
  A -->|"yes"| L["ReentrantLock<br/>unlock in finally"]
```

**3 points to say:**

1. Default to **`synchronized`**; use **`ReentrantLock`** for timeout, interrupt, fairness, several `Condition`s, and **always `unlock()` in `finally`**.
2. **`ReadWriteLock`**: many readers at once when reads dominate; you **cannot upgrade** read → write.
3. **`StampedLock`**: adds **optimistic reads** but is **not reentrant**.

## 1. How do the two differ?

| Criterion | `synchronized` | `ReentrantLock` |
|---|---|---|
| Release | automatic | mandatory `finally` |
| Timed wait | No | `tryLock(timeout)` |
| Interruptible wait | No | `lockInterruptibly()` |
| Fairness | No | optional (slower) |
| Conditions | one (wait/notify) | many via `newCondition()` |

## 2. How does `tryLock` help?

```java
if (lock.tryLock(200, TimeUnit.MILLISECONDS)) {
    try { transfer(); } finally { lock.unlock(); }
} else {
    throw new BusyException();   // no endless wait, avoids deadlock
}
```

## 3. When do you use a `ReadWriteLock`?

`ReentrantReadWriteLock`: **many threads read in parallel**, writes are exclusive.
- It only pays off with **many reads, few writes, and long enough read sections**; otherwise its overhead exceeds the gain.
- **Downgrading** write → read works; **upgrading** read → write doesn't (self-deadlock).

## 4. How is `StampedLock` different?

- `tryOptimisticRead()` **locks nothing**; after reading, call `validate(stamp)`.
- If a write happened in between, re-read under a read lock.
- Fast for read-heavy data, but **not reentrant** and **no `Condition`s**.

## Follow-up questions

- **How do virtual threads affect the choice?** On Java 21–23, `ReentrantLock` doesn't pin the carrier like `synchronized` does; since JDK 24 that difference is gone.
- **Do you always need a lock?** Often not: `ConcurrentHashMap`, `AtomicReference`, immutable objects.
- **Trap:** "Fair locks are always better." Fairness cuts throughput significantly; use it only when starvation is a real problem.
