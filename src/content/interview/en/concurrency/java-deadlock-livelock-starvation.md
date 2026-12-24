---
title: "What is a deadlock, and how do you detect and prevent it? How do livelock and starvation differ?"
level: mid
access: pro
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
  wrong:
    - "`volatile` only makes reads and writes of a field visible across threads. It does not change how monitors are acquired."
    - "The two stuck threads still hold `A` and `B`. New threads needing those locks just wait as well."
    - "Fairness only decides who in the queue gets a lock first. Here no lock is ever released to hand out."
---

## Short answer

**Deadlock** is threads **waiting on each other in a circle**: each holds a lock the other needs. Prevent it by **taking locks in a fixed order** or **`tryLock` with a timeout**.

```mermaid
flowchart TD
  T1["Thread 1 holds lock A"] -->|"waits for lock B"| T2["Thread 2 holds lock B"]
  T2 -->|"waits for lock A"| T1
  T1 -.->|"break the cycle"| F["Lock in fixed order<br/>or tryLock with timeout"]
```

**3 points to say:**

1. Detect it with a thread dump.
2. Livelock: running but making no progress.
3. Starvation: one thread never gets its turn.

## 1. The classic example and its fix?

Like two people meeting on a narrow bridge, each waiting for the other to back off. A rule like "cars from the north always yield" ends the jam.

```java
// Thread 1: lock(A) then lock(B); Thread 2: lock(B) then lock(A) → deadlock
Object first = a.id() < b.id() ? a : b, second = first == a ? b : a;
synchronized (first) { synchronized (second) { transfer(a, b); } }   // always the same order
```

## 2. How do you detect it?

- `jstack <pid>`: the JVM prints "Found one Java-level deadlock".
- Monitor with `ThreadMXBean.findDeadlockedThreads()`.
- Symptoms: hanging requests, low CPU, exhausted thread pool.

## 3. How do livelock and starvation differ?

| Problem | Looks like | Fix |
|---|---|---|
| Deadlock | frozen, waiting on each other | lock order, `tryLock` |
| Livelock | running, endlessly yielding | random wait before retrying |
| Starvation | one thread never gets a turn | fair lock |

## Follow-up questions

- **The four conditions for deadlock?** Mutual exclusion, hold and wait, no preemption, circular wait; break one and it's gone.
- **Do databases deadlock?** Yes; the DB detects it and aborts one transaction, so code must retry.
- **Trap:** "A fair lock removes deadlock." Fairness only fights starvation; the two threads still wait forever.
