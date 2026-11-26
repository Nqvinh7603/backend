---
title: "What is the JIT, and how does it affect benchmarks and freshly started services?"
level: senior
access: pro
order: 350
tags: [jit, jvm, performance]
posts: [java-co-ban]
related: [jdk-jre-jvm-and-how-java-runs, java-exception-performance-cost, java-lts-versions-and-distributions]
---

## Short answer

The JIT (Just-In-Time compiler) watches which code runs often and compiles it into optimized machine code at runtime. HotSpot uses tiered compilation: start in the interpreter, move to C1 (fast compile, light optimization), and send truly hot code to C2 (aggressive optimization: inlining, escape analysis, eliminating redundant checks). Consequences: a freshly started service is noticeably slower for the first tens of seconds to a few minutes (warm-up), and hand-written benchmarks using a `System.nanoTime()` loop usually measure the wrong thing.

## Deep dive

### Impact in production

Right after a deploy, p99 latency can be several times higher because code still runs interpreted, classes are being loaded, and connection pools and caches are empty. With rolling deploys or autoscaling, a new pod taking full traffic increases timeouts.

Mitigations:
- A readiness probe that only reports ready after a warm-up step (call the main endpoints, initialize pools).
- Ramp traffic gradually (load balancer slow start, canary).
- CDS/AppCDS (class data sharing) cuts class-loading time; Java 24+ adds an AOT cache (Project Leyden) with pre-loaded and linked classes, and Java 25 also stores JIT profiles in it.
- GraalVM native image or CRaC (checkpoint/restore) when you need millisecond startup, at the cost of some peak optimization or a more complex build.

### Impact on benchmarks

The JIT can remove code whose result is unused (dead code elimination), hoist constant results out of loops, or deoptimize when an assumption breaks. A naive benchmark measures interpreter time, GC, and sometimes... nothing at all. Use JMH: warm-up iterations, separate JVM forks, and `Blackhole` to prevent dead code elimination.

```java
@Benchmark
public void parse(Blackhole bh) { bh.consume(Integer.parseInt("12345")); }
```

## Tips & follow-ups

- Senior angle: track latency by pod age; a spike that repeats after every deploy is warm-up, not a bug.
- A container with a very low CPU limit (e.g. 0.5 core) makes JIT compiler threads compete with requests and stretches warm-up.
- `-XX:+PrintCompilation` or JFR shows which methods get compiled and whether deoptimizations happen.
- **Common misconception:** "Run a loop 1000 times and average it, that's a Java benchmark." Without warm-up and forks the result is often off by an order of magnitude.
