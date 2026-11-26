---
title: "A Java service in production is at 100% CPU, or hung and not responding. How do you investigate?"
level: senior
access: pro
order: 100
tags: [troubleshooting, thread-dump, cpu, production]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-outofmemoryerror-types-memory-leak, g1-vs-zgc-gc-tuning, tomcat-threads-connections-limits]
---

## Short answer

First limit the impact (pull the instance from the load balancer, and keep one bad instance for investigation rather than restarting everything), then capture evidence before it's gone: GC logs, several thread dumps 5–10 seconds apart, per-thread CPU. Triage quickly: is the CPU burned by GC (heap almost full, continuous GC) or by application code (loops, regex, serialisation)? A hang with low CPU usually means blocked threads: a deadlock, an exhausted connection pool, or waiting on a downstream with no timeout.

## Deep dive

### 100% CPU
1. `top -H -p <pid>` to find the hot thread, convert the TID to hex (`printf '%x' 12345`).
2. `jcmd <pid> Thread.print > td1.txt`, search for `nid=0x3039` to see that thread's stack. Repeat a few times: the same stack each time means a hot loop.
3. If it's `GC Thread`/`G1 Conc` threads: read the GC log, `jstat -gcutil <pid> 1000`; old gen near 100% with back-to-back full GCs is a memory problem (leak or undersized heap), not a CPU problem.
4. Profiling beats guessing: async-profiler (`asprof -d 30 -e cpu -f flame.html <pid>`) or JFR, both low-overhead enough for production.

Usual culprits: catastrophic regex backtracking, a `HashMap` used concurrently without synchronisation (infinite loop on old JDKs), excessive logging, serialising huge objects, retries without backoff.

### Hung, low CPU
- Thread dump: many threads `BLOCKED` on the same monitor → lock contention; the JVM prints "Found one Java-level deadlock" by itself.
- Request threads `WAITING` in `HikariPool.getConnection` → pool exhaustion (long transactions, leaked connections, a slow DB).
- Threads `RUNNABLE` in `socketRead` → HTTP/DB calls with no timeout.
- Tomcat out of worker threads: every new request queues and even the health check fails.

Root fixes: timeouts on every network call, bulkheads/dedicated pools per downstream, circuit breakers.

## Tips & follow-ups

- Bonus points: you need several dumps to compare; a single dump is easy to misread.
- For virtual threads use `jcmd <pid> Thread.dump_to_file -format=json`, since `Thread.print` doesn't list them.
- Name thread pools clearly (`order-worker-%d`) so dumps are readable.
- **Common misconception:** restarting immediately is the fix. It destroys the evidence; take dumps first, on at least one instance.
