---
title: "What is virtual thread pinning, how much did JDK 24 fix, and how do you find pinning in production?"
level: senior
access: max
order: 520
subtopic: java-25-concurrency
tags: [virtual-thread, pinning, jep-491, jfr, java-25]
posts: [nang-java-21-len-25, executorservice-va-virtual-thread]
related: [java-virtual-threads, synchronized-how-it-works, scopedvalue-vs-threadlocal]
quiz:
  question: "JDK 21, 4 carrier threads, 100 virtual threads each run `synchronized (lock) { Thread.sleep(100); }` (one lock per task). Roughly how long?"
  options:
    - "About 2.5 seconds: only 4 tasks run at a time because virtual threads are pinned"
    - "About 100 ms: virtual threads always release the carrier when sleeping"
    - "About 10 seconds: `synchronized` forces all 100 tasks to run one by one"
    - "It hangs forever: virtual threads can't use `synchronized`"
  answer: 0
  why: "On JDK 21–23, blocking inside `synchronized` pins the virtual thread to its carrier, so only 4 tasks run at once: 25 rounds × 100 ms. Each task has its own lock, so they aren't serialized. JDK 24+ takes about 100 ms."
  wrong:
    - "True on JDK 24 and later, or when sleeping outside `synchronized`. On JDK 21, sleeping inside it holds the carrier."
    - "Each task has its own lock, so nothing contends. The limit is the 4 carriers: 4 tasks at a time, not 1."
    - "Virtual threads can use `synchronized`. On JDK 21 they just get pinned and slow down; nothing hangs."
---

## Short answer

**Pinning**: a virtual thread blocks but **can't release its carrier thread**. On JDK 21–23, blocking inside `synchronized` pins; **JDK 24 (JEP 491)** fixed that. Native calls still pin.

```mermaid
flowchart TD
  V["Virtual thread blocks on I/O"] --> Q{"Where is it?"}
  Q -->|"plain Java code"| U["Releases carrier"]
  Q -->|"synchronized, JDK 21–23"| P["Pins carrier"]
  Q -->|"synchronized, JDK 24+"| U
  Q -->|"native call (JNI, FFM)"| P
```

**3 points to say:**

1. Carriers equal the core count; pin a few and the app stalls.
2. Move to Java 25 instead of rewriting every `synchronized`.
3. Measure with JFR `jdk.VirtualThreadPinned`.

## 1. How much does pinning cost?

Measured with 100 tasks, 4 carriers, each task doing `synchronized` then `sleep(100)`:

| JDK | Time |
| --- | --- |
| 21 | 2,606 ms (only 4 tasks per round) |
| 25 | 116 ms |

## 2. How do you find pinning?

- **JFR**: the `jdk.VirtualThreadPinned` event has a stack trace; by default it records pins longer than 20 ms.
- **JDK 21–23**: `-Djdk.tracePinnedThreads=full` prints a stack on pinning; JDK 24 removed this flag.
- **Symptoms**: low CPU, high latency, a thread dump full of waiting virtual threads while every carrier is busy.

## Follow-up questions

- **Stuck on JDK 21?** Replace `synchronized` around I/O with `ReentrantLock`, or upgrade to a driver that already did.
- **What about native calls that pin?** Isolate them: cap them with a `Semaphore` or run them on a separate platform-thread pool.
- **Trap:** "Pinning is a deadlock." No, it just cuts parallelism down to the number of carriers.
