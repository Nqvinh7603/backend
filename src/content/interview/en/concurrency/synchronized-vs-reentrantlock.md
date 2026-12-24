---
title: "How do synchronized and ReentrantLock differ? When would you use ReadWriteLock or StampedLock?"
level: mid
access: pro
order: 240
subtopic: shared-state
tags: [lock, reentrantlock, synchronized]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-deadlock-livelock-starvation, java-virtual-threads]
quiz:
  question: "You must wait at most 100 ms for a lock, then give up and return an error. What do you use?"
  options:
    - "`synchronized`, since the JVM expires locks after a while"
    - "`ReentrantLock.tryLock(100, MILLISECONDS)`, with `unlock()` in `finally`"
    - "A `StampedLock` optimistic read, since it never blocks anyone"
    - "`ReadWriteLock`, upgrading the read lock to a write lock when needed"
  answer: 1
  why: "`synchronized` waits forever with no timeout; `ReentrantLock` has `tryLock` with a timeout. `ReadWriteLock` cannot upgrade read to write, and an optimistic read is not a lock for writing."
  wrong:
    - "The JVM never releases a monitor by itself. A thread waiting on `synchronized` waits forever, with no timeout."
    - "An optimistic read takes no lock; it only hands out a stamp to validate later. There is no waiting for a lock in it."
    - "Asking for the write lock while holding the read lock hangs forever, since `ReentrantReadWriteLock` has no upgrade."
---

## Short answer

Both are **reentrant locks**. **`synchronized`** is short and releases itself; **`ReentrantLock`** adds **`tryLock` with a timeout**, interruptible waits, fairness, but **you must `unlock()` yourself**.

```mermaid
flowchart TD
  Q["Need to guard shared data"] --> R{"Mostly reads, few writes?"}
  R -->|"yes"| W["ReadWriteLock<br/>or StampedLock"]
  R -->|"no"| A{"Need timeout, interrupt, fairness?"}
  A -->|"no"| S["synchronized"]
  A -->|"yes"| L["ReentrantLock<br/>unlock in finally"]
```

**3 points to say:**

1. Default to `synchronized`.
2. Always `unlock()` in `finally`.
3. Many reads, few writes: `ReadWriteLock`.

## 1. What does `tryLock` give you?

Like waiting for a lift: `synchronized` waits forever; `tryLock` waits at most 100 ms, then takes the stairs (returns an error) instead of getting stuck.

```java
if (lock.tryLock(100, MILLISECONDS)) {
    try { update(); } finally { lock.unlock(); }
} else throw new BusyException();
```

## 2. How do they differ?

| | `synchronized` | `ReentrantLock` |
|---|---|---|
| Timeout | no | `tryLock` |
| Interrupt while waiting | no | `lockInterruptibly` |
| Fairness | no | optional |
| Releases itself | yes | must `unlock()` |

## 3. When do you use `ReadWriteLock`?

When reads dominate: many threads read at once, writes are exclusive. You can't upgrade a read lock to a write lock.

## Follow-up questions

- **How is `StampedLock` different?** It has optimistic reads (no lock, validate later), but it isn't reentrant.
- **Forget `unlock()`?** The lock is held forever and other threads get stuck.
- **Trap:** "`synchronized` can wait at most N ms." It waits forever; for a timeout use `tryLock`.
