---
title: "How do synchronized and ReentrantLock differ? When would you use ReadWriteLock or StampedLock?"
level: mid
access: free
order: 60
tags: [lock, reentrantlock, synchronized]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-deadlock-livelock-starvation, java-virtual-threads]
---

## Short answer

Both are reentrant locks with the same visibility semantics. `synchronized` is concise, releases automatically and is enough most of the time. `ReentrantLock` adds `tryLock` with a timeout, `lockInterruptibly`, a fair mode and multiple `Condition`s, at the cost of calling `unlock()` yourself in `finally`. `ReadWriteLock` lets many readers in at once when reads dominate; `StampedLock` adds optimistic reads but isn't reentrant.

## Deep dive

```java
if (lock.tryLock(200, TimeUnit.MILLISECONDS)) {
  try { transfer(); } finally { lock.unlock(); }
} else {
  throw new BusyException(); // don't wait forever, avoids deadlock
}
```

| | `synchronized` | `ReentrantLock` |
|---|---|---|
| Release | Automatic | Mandatory `finally` |
| Timed wait | No | `tryLock(timeout)` |
| Interruptible wait | No | `lockInterruptibly()` |
| Fairness | No | Optional (slower) |
| Conditions | One (wait/notify) | Many via `newCondition()` |

**`ReentrantReadWriteLock`**: readers run in parallel, writers are exclusive. It only pays off with many reads, few writes and long enough read sections; otherwise the bookkeeping costs more than it saves. You can downgrade write → read, but not upgrade read → write (you'll deadlock yourself).

**`StampedLock`**: `tryOptimisticRead()` locks nothing; after reading, call `validate(stamp)` and if a write slipped in, re-read under a read lock. Fast for read-heavy data, but not reentrant and no `Condition` support.

## Tips & follow-ups

- Default to `synchronized`; reach for `ReentrantLock` only when you need what it adds.
- On Java 21–23 with virtual threads, `ReentrantLock` doesn't pin the carrier the way `synchronized` does; from JDK 24 that difference is gone.
- Often you need no lock at all: `ConcurrentHashMap`, `AtomicReference`, immutable objects.
- **Common misconception:** a fair lock is always better. Fairness cuts throughput noticeably; use it only when starvation is a real problem.
