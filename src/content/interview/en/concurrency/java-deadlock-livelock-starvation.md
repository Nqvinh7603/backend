---
title: "What is a deadlock, and how do you detect and prevent it? How do livelock and starvation differ?"
level: mid
access: free
order: 250
subtopic: shared-state
tags: [deadlock, lock, thread-dump]
posts: [race-condition-volatile-deadlock]
related: [synchronized-vs-reentrantlock, synchronized-how-it-works, thread-pool-sizing]
quiz:
  question: "Thread 1 locks `A` then waits for `B`; thread 2 locks `B` then waits for `A`. Which change removes this deadlock?"
  options:
    - "Mark both lock objects as `volatile`"
    - "Add more threads so one is always free to take a lock"
    - "Make every thread acquire the locks in one fixed order"
    - "Switch to fair locks so long waiters get priority"
  answer: 2
  why: "A fixed lock order breaks the circular-wait condition, so the deadlock cannot happen. Fair locks only prevent starvation; the two threads still hold one lock each and wait forever."
---

## Short answer

A **deadlock** is threads **waiting on each other in a cycle**: each holds a lock the other needs. Prevent it by **acquiring locks in a fixed order** or with **`tryLock` and a timeout**; detect it with a **thread dump**.

```mermaid
flowchart TD
  T1["Thread 1 holds lock A"] -->|"waits for lock B"| T2["Thread 2 holds lock B"]
  T2 -->|"waits for lock A"| T1
  T1 -.->|"break the cycle"| F["Lock in fixed order<br/>or tryLock with timeout"]
```

**3 points to say:**

1. A deadlock needs all **four Coffman conditions**; prevent it by breaking one: a **fixed lock order** or **`tryLock` with a timeout**.
2. Detect it with a **thread dump** (`jstack`, the JVM reports "Found one Java-level deadlock") or monitor `ThreadMXBean.findDeadlockedThreads()`.
3. **Livelock**: threads keep running but make no progress (fix with random backoff); **starvation**: one thread never gets its turn (use a fair lock).

## 1. What are the four Coffman conditions?

- **Mutual exclusion**: a resource is held by one thread.
- **Hold and wait**: holding one lock while waiting for another.
- **No preemption**: nobody can take a lock away from another thread.
- **Circular wait**: A waits for B, B waits for A.

## 2. The classic example and its fix?

```java
// Transferring A→B and B→A at once: deadlock if locking in argument order
void transfer(Account from, Account to, long amt) {
    Account first = from.id() < to.id() ? from : to;   // fixed order
    Account second = first == from ? to : from;
    synchronized (first) { synchronized (second) { move(from, to, amt); } }
}
```

Prevention:
- **A global lock order** (by id): breaks the circular wait.
- **`tryLock(timeout)`**: on failure release everything and retry with jitter.
- **Hold locks as briefly as possible**: no I/O or foreign callbacks while holding one.
- **Fewer locks**: concurrent structures or one coarser lock.

## 3. How do you detect it?

- `jstack <pid>` or `jcmd <pid> Thread.print`.
- Monitoring via `ThreadMXBean.findDeadlockedThreads()`.
- Both `synchronized` and `ReentrantLock` deadlocks are detected.

## 4. How do livelock and starvation differ?

| Phenomenon | Do threads run? | Example | Fix |
|---|---|---|---|
| Deadlock | blocked | circular lock wait | lock ordering, `tryLock` |
| Livelock | running, no progress | both sides fail `tryLock`, back off, retry at the same moment | randomized backoff |
| Starvation | one thread never gets its turn | unfair locks, low priority | fair locks, bounded hold times |

## Follow-up questions

- **Deadlocks beyond Java locks?** Thread-pool starvation deadlock: tasks wait for `Future`s of subtasks on the same pool, and when it's full everyone waits. Databases also deadlock between transactions; the DB detects it and aborts one side.
- **Production hangs: what do you do?** Take 2–3 thread dumps a few seconds apart and see which threads sit at the same spot.
- **Trap:** "Deadlock drives CPU up." Blocked threads keep CPU low; high CPU with no progress suggests livelock.
