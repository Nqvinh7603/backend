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

In a deadlock, threads wait on each other in a circle, each holding a lock the other needs. Prevent it by taking locks in a fixed order, or by using `tryLock` with a timeout.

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

## 1. Detecting a deadlock with a thread dump

The transfer API stops answering, the CPU is nearly idle, the log shows no errors, and the thread pool slowly runs dry. Run `jstack <pid>`. A deadlock shows up as "Found one Java-level deadlock", with the lock each thread is waiting for and who holds it.

To hear about it early, have a job call `ThreadMXBean.findDeadlockedThreads()` at intervals and send an alert when the result isn't `null`.

## 2. Preventing deadlock with a fixed lock order

Thread 1 moves money from A to B, so it locks A and asks for B. Thread 2 goes the other way, locks B and asks for A. Neither lets go. The fix is to always lock the account with the smaller id first, whichever way the money goes:

```java
// Thread 1: lock(A) then lock(B); Thread 2: lock(B) then lock(A) → deadlock
Object first = a.id() < b.id() ? a : b, second = first == a ? b : a;
synchronized (first) { synchronized (second) { transfer(a, b); } }   // always the same order
```

Now both threads ask for the same lock first, so one waits until the other finishes. When there is no natural order, use `ReentrantLock.tryLock` with a timeout: if you can't get the second lock, release the first and try again.

## 3. Livelock and starvation

If two threads release and retry in step, they keep colliding. That is a livelock: the CPU is busy and nothing gets done. Having each side wait a random time before retrying breaks it up.

In starvation only one thread suffers: the lock is released regularly, but others always grab it first. `new ReentrantLock(true)` hands the lock out in waiting order, at the cost of speed.

## Follow-up questions

- **What four conditions does a deadlock need?** Mutual exclusion, hold and wait, no preemption, circular wait. Break one and it can't happen.
- **Do databases deadlock?** Yes. The database detects it and aborts one transaction, and your code has to retry.
- **Trap:** Switching to a fair lock doesn't clear a deadlock. Fairness only orders the queue for a released lock, and here nobody releases one.
