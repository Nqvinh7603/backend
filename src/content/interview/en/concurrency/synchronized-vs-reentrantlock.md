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

Both let one thread in at a time and are reentrant. `synchronized` releases itself. `ReentrantLock` adds a timeout, interruptible waiting and fair queueing, but you must call `unlock()` yourself.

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

## 1. Waiting for a lock with a timeout: `tryLock`

A thread holding the lock calls an outside API and hangs there. Threads waiting on `synchronized` wait forever, and requests pile up until no threads are left. `tryLock` lets a thread stop waiting after a set time, here 100 ms:

```java
if (lock.tryLock(100, MILLISECONDS)) {
    try { update(); } finally { lock.unlock(); }
} else throw new BusyException();
```

After 100 ms the user gets a "busy" error and can try again.

## 2. `lockInterruptibly()` and fair locks

`lockInterruptibly()` lets you interrupt a thread that is waiting for the lock; an interrupt can't pull a thread out of waiting on `synchronized`. `new ReentrantLock(true)` lets the longest waiter go first, at the cost of throughput.

If you need none of that, write `synchronized`. Leaving the block releases the lock, even on an exception, so there is nothing to forget.

## 3. `ReadWriteLock` and `StampedLock` for read-heavy data

Take a price list that is read all the time and rarely changed: threads that only read have no reason to block each other. `ReentrantReadWriteLock` lets many threads read together while a writer works alone. Ask for the write lock while holding the read lock and the thread hangs itself; release the read lock first.

`StampedLock` adds optimistic reads: read without locking, then call `validate(stamp)`, and read again if someone wrote in between. It isn't reentrant and is hard to get right, so use it only when you have measured the read lock to be the bottleneck.

## Follow-up questions

- **Forget `unlock()`?** The lock is held forever and other threads get stuck.
- **Is `ReentrantLock` faster?** Don't pick it for speed. Pick it when you need `tryLock`, interruption or fairness.
- **Trap:** Calling `tryLock` and ignoring a `false` result. The code goes on to change the data without the lock, then `unlock()` throws `IllegalMonitorStateException`.
