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
    - "Virtual threads can use `synchronized`. In this example on JDK 21 they just get pinned and slow down; nothing hangs."
---

## Short answer

Pinning is when a virtual thread blocks but can't release its carrier thread. JDK 21–23 pin when blocking inside `synchronized`; JDK 24 (JEP 491) fixed that. Native calls still pin.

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

## 1. Running 100 tasks on JDK 21 and JDK 25

Measured with 4 carriers, each task taking its own lock and calling `sleep(100)` inside `synchronized`. JDK 21 needs 2,606 ms, JDK 25 needs 116 ms.

On JDK 21 a sleeping task keeps its carrier, so only 4 tasks fit in a round and it takes 25 rounds of 100 ms. From JDK 24 a sleeping task hands its carrier to another one, so all 100 sleep at nearly the same time.

## 2. Finding pinned threads with JFR

Low CPU with high latency is the usual sign: every carrier is held and other virtual threads queue up. To find the line that pins, record with JFR and look for the `jdk.VirtualThreadPinned` event. It comes with a stack trace, and by default only pins longer than 20 ms are recorded.

JDK 21–23 also have `-Djdk.tracePinnedThreads=full`, which prints the stack on each pin. JDK 24 removed the flag, so if an old start script still sets it, switch to JFR.

## Follow-up questions

- **Stuck on JDK 21?** Replace `synchronized` around I/O with `ReentrantLock`, or upgrade to a driver version that already did.
- **What about native calls that pin?** Cap them with a `Semaphore`, or run them on a separate platform-thread pool.
- **Trap:** Don't treat pinning as a speed problem only. If every carrier is pinned waiting for a lock, and the virtual thread next in line for it has no carrier to run on, the app hangs for good.
