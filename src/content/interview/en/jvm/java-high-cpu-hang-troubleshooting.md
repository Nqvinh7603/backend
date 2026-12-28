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

Pull the bad instance from the load balancer but keep it running, take a few thread dumps and the GC log, then restart. A hang with low CPU usually means threads are waiting.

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

## 1. High CPU: find the hot thread with `top -H`

`top -H -p <pid>` splits CPU by thread. Say TID 12345 is at the top:

1. Run `jcmd <pid> Thread.print` three times, a few seconds apart.
2. Find `nid=12345` in each dump. JDK 17 and older print hex; `printf '%x' 12345` gives `3039`, so look for `nid=0x3039`.
3. If all three show the same stack, the hot loop is there.

If the hot thread is called `GC Thread#0` or similar, turn to memory: there is a leak, or the heap is too small. When CPU is spread over many threads, dumps don't show much, so run async-profiler or JFR. Both are fine in production.

## 2. Low CPU but hung: find what threads wait for

All the Tomcat threads are waiting for something. The dump tells you where:

| Seen in the dump | Meaning |
|---|---|
| Many threads `BLOCKED` on one lock | lock contention, maybe deadlock |
| Threads waiting in `HikariPool.getConnection` | DB connections used up |
| Threads `RUNNABLE` in `NioSocketImpl.implRead` (JDK 12 and older: `socketRead0`) | network call without a timeout |

For the long run, put a timeout on every network call and give each downstream service its own pool, so one slow service can't hold every thread.

## Follow-up questions

- **Why several thread dumps?** Comparing them shows the stacks that repeat; one dump is easy to misread.
- **With virtual threads?** `jcmd <pid> Thread.dump_to_file -format=json`, because `Thread.print` doesn't list them.
- **Trap:** Restart right away and the system comes back, but the stuck threads' stacks are gone and next time you still won't know why. Dump at least one instance first.
