---
title: "A Java service in production is at 100% CPU, or hung and not responding. How do you investigate?"
level: senior
access: pro
order: 340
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
    - "Take a thread dump and find `nid=0x3039` to see that thread's stack"
  answer: 3
  why: "A thread dump lists the TID in hex as `nid`, so convert 12345 to `0x3039` to find the right stack; take a few dumps apart to spot a hot loop. Restarting first throws away the evidence."
---

## Short answer

First **reduce the impact** and **keep one broken instance**, then **capture evidence before it's gone**: GC log, a few thread dumps 5–10 seconds apart, CPU per thread. Classify: high CPU from **GC** or from **code**; a hang with low CPU is usually **blocked threads**.

```mermaid
flowchart TD
  S["CPU 100% or hang"] --> K["Pull from LB<br/>keep one bad instance"]
  K --> E["Capture GC log,<br/>a few thread dumps"]
  E --> Q{"High CPU?"}
  Q -->|"Yes"| T["top -H, TID in hex<br/>GC or code?"]
  Q -->|"Low, hung"| B["Look for BLOCKED,<br/>empty pool, no timeout"]
```

**3 points to say:**

1. **Reduce the impact**, **keep one broken instance**, gather evidence before restarting.
2. High CPU: **`top -H`** → TID in hex → **thread dump**; tell **GC** from **code**; profile with **async-profiler/JFR**.
3. Hung with low CPU: look for **`BLOCKED`**, an **exhausted pool**, sockets **without timeouts**; fix the root with timeouts, bulkheads, circuit breakers.

## 1. What do you do at 100% CPU?

1. **Find the hungry thread**: `top -H -p <pid>`, convert the TID to hex (`printf '%x' 12345`).
2. **Look at its stack**: `jcmd <pid> Thread.print > td1.txt`, search for `nid=0x3039`. Repeat a few times: the same stack means a hot loop.
3. **If it's a GC thread** (`GC Thread`, `G1 Conc`): check the GC log and `jstat -gcutil <pid> 1000`. Old gen near 100% with constant full GCs is **a memory problem** (a leak or too small a heap), not a CPU one.
4. **Profile instead of guessing**: async-profiler (`asprof -d 30 -e cpu -f flame.html <pid>`) or JFR, both usable in production with low overhead.

## 2. What are the usual CPU culprits?

- **Catastrophic regex backtracking**.
- **A `HashMap` used concurrently** without synchronization (an infinite loop on old JDKs).
- **Excessive logging**, serializing huge objects.
- **Retries without backoff**.

## 3. A hang with low CPU: how do you read the dump?

| Sign in the thread dump | Meaning |
|---|---|
| Many threads `BLOCKED` on the same monitor | lock contention; the JVM prints "Found one Java-level deadlock" if there is one |
| Request threads `WAITING` in `HikariPool.getConnection` | exhausted pool: long transactions, leaked connections, a slow DB |
| Threads `RUNNABLE` in `socketRead` | HTTP/DB calls without a timeout |
| Tomcat out of worker threads | new requests queue up, health checks die too |

**Root fixes**: timeouts on every network call, bulkheads (separate pools) per downstream, circuit breakers.

## Follow-up questions

- **Why take several thread dumps?** Only comparison shows repeating stacks; a single dump is easy to misread.
- **What if the app uses virtual threads?** `jcmd <pid> Thread.dump_to_file -format=json`, because `Thread.print` doesn't list them.
- **How do you make dumps easier to read?** Give thread pools clear names (`order-worker-%d`).
- **Trap:** "Restart immediately." It wipes the evidence; take dumps first, at least on one instance.
