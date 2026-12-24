---
title: "A Java service in production is at 100% CPU, or hung and not responding. How do you investigate?"
level: senior
access: max
order: 370
subtopic: production-troubleshooting
tags: [troubleshooting, thread-dump, cpu, production]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-outofmemoryerror-types-memory-leak, g1-vs-zgc-gc-tuning, tomcat-threads-connections-limits]
quiz:
  question: "A Java pod hits 100% CPU. `top -H -p <pid>` shows thread TID 12345 as the hottest. What is a sensible next step?"
  options:
    - "Restart the pod right away to drop the CPU, then read the logs"
    - "Raise `-Xmx` so GC runs less and takes load off the CPU"
    - "Turn on `DEBUG` logging everywhere to find the running loop"
    - "Take a thread dump and find the thread with `nid` 12345 to see its stack"
  answer: 3
  why: "A thread dump lists the OS TID as `nid`: decimal on JDK 21+ (`nid=12345`), hex on JDK 17 and older (`nid=0x3039`); take a few dumps apart to spot a hot loop. Restarting first throws away the evidence."
  wrong:
    - "A restart wipes the hot thread's stack, which is the evidence; take thread dumps first, then restart."
    - "Nothing shows GC is the culprit yet; see what the hot thread is running before changing any setting."
    - "Global `DEBUG` logging adds load without showing the spinning line of code; the thread's stack shows it at once."
---

## Short answer

**Limit the impact**, **keep one broken instance**, then **collect evidence before restarting**: thread dumps, GC logs, CPU per thread. A hang with low CPU usually means **threads are waiting**.

```mermaid
flowchart TD
  S["CPU 100% or hang"] --> K["Pull from LB<br/>keep one bad instance"]
  K --> E["Capture GC log,<br/>a few thread dumps"]
  E --> Q{"High CPU?"}
  Q -->|"Yes"| T["top -H, find nid in dump<br/>GC or code?"]
  Q -->|"Low, hung"| B["Look for BLOCKED,<br/>empty pool, no timeout"]
```



**3 points to say:**

1. Evidence first, restart later.
2. High CPU: hottest thread, then a dump.
3. Low CPU: blocked threads, empty pools.

## 1. What do you do at 100% CPU?

Like diagnosing a patient: find where it hurts most (the CPU-hungry thread), then take a few X-rays (thread dumps) to be sure.

1. `top -H -p <pid>` finds the hottest thread, say TID 12345.
2. `jcmd <pid> Thread.print`, search for `nid=12345` (JDK 17 and older print hex: `printf '%x' 12345` gives `nid=0x3039`); take several, and the same stack each time is the hot loop.
3. If the hot thread is a GC thread, it's a **memory** problem (leak, small heap), not code.
4. Measure, don't guess: async-profiler or JFR, both safe in production.

## 2. A hang with low CPU: how do you read the dump?

| Seen in the dump | Meaning |
|---|---|
| Many threads `BLOCKED` on one lock | lock contention, maybe deadlock |
| Threads waiting in `HikariPool.getConnection` | DB connections used up |
| Threads `RUNNABLE` in `socketRead` | network call without a timeout |

Root fix: timeouts on every network call, a separate pool per downstream service.

## Follow-up questions

- **Why several thread dumps?** Comparing them shows the stacks that repeat; one dump is easy to misread.
- **With virtual threads?** `jcmd <pid> Thread.dump_to_file -format=json`, because `Thread.print` doesn't list them.
- **Trap:** "Restart right away and it's fixed." A restart erases the evidence; dump first, on at least one instance.
