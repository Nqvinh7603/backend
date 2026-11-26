---
title: "What is a deadlock, and how do you detect and prevent it? How do livelock and starvation differ?"
level: mid
access: free
order: 80
tags: [deadlock, lock, thread-dump]
posts: [race-condition-volatile-deadlock]
related: [synchronized-vs-reentrantlock, synchronized-how-it-works, thread-pool-sizing]
---

## Short answer

A deadlock is when threads wait on each other in a cycle, each holding a lock the other needs, so none can proceed. It requires all four Coffman conditions: mutual exclusion, hold and wait, no preemption, circular wait. Prevent it by breaking one condition, most commonly by acquiring locks in a fixed global order or using `tryLock` with a timeout. Detect it with a thread dump (`jstack`); the JVM prints "Found one Java-level deadlock".

## Deep dive

```java
// Transfers A→B and B→A at the same time: deadlock
void transfer(Account from, Account to, long amt) {
  Account first = from.id() < to.id() ? from : to;   // fixed order
  Account second = first == from ? to : from;
  synchronized (first) { synchronized (second) { move(from, to, amt); } }
}
```

Prevention:
- **Global lock ordering** (by id) so no cycle can form.
- **`tryLock(timeout)`**; on failure release everything and retry with jitter.
- Keep critical sections short; never do I/O or call unknown callbacks while holding a lock.
- Fewer locks: concurrent data structures, or one coarser lock.

Detection: `jstack <pid>` or `jcmd <pid> Thread.print`; `ThreadMXBean.findDeadlockedThreads()` for monitoring. Both `synchronized` and `ReentrantLock` deadlocks are detected.

**Livelock**: threads keep running but keep yielding to each other and make no progress (both `tryLock` fail, both back off, both retry at the same moment). Fix with randomized backoff. **Starvation**: a thread never gets the resource because others always win (unfair locks, low priority).

Deadlocks also happen at the pool level: a task waits on the `Future` of a subtask submitted to the same pool; when the pool is full, everyone waits. Databases have deadlocks between transactions too; the DB detects them and aborts one side.

## Tips & follow-ups

- Senior signal: mention thread-pool starvation deadlocks and database deadlocks, not just Java locks.
- Follow-up: "Production is hung, what do you do?" → take 2–3 thread dumps a few seconds apart and look for threads stuck at the same frame.
- **Common misconception:** deadlocks spike CPU. The threads are blocked, so CPU is usually low; high CPU with no progress points to a livelock.
