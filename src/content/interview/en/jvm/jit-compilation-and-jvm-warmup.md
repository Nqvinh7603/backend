---
title: "What is the JIT, and how does it affect benchmarks and freshly started services?"
level: senior
access: pro
order: 150
subtopic: jvm-internals
tags: [jit, jvm, performance]
posts: [java-co-ban]
related: [jdk-jre-jvm-and-how-java-runs, java-exception-performance-cost, java-lts-versions-and-distributions]
quiz:
  question: "A hand-written `System.nanoTime()` benchmark shows the first call 20 times slower than the 1000th. What explains it, and how should you measure?"
  options:
    - "GC must clean the heap first; call `System.gc()` before measuring"
    - "The CPU ramps up its clock; run on a faster machine"
    - "Early calls run in the interpreter, then the JIT compiles hot code; use JMH"
    - "The `.class` file is reloaded each time; call `nanoTime` more often"
  answer: 2
  why: "Hot code moves from the interpreter to C1 and then C2, so early calls are much slower. JMH handles warm-up, dead-code elimination and other traps that hand-made timing loops miss."
---

## Short answer

The **JIT** watches which code runs often and **compiles it into optimized machine code**: interpreter → **C1** → **C2**. As a result a freshly started service is **noticeably slower for tens of seconds to a few minutes** (warm-up), and **hand-written benchmarks with `System.nanoTime()` usually measure wrong**.

```mermaid
flowchart TD
  S["New pod starts"] --> I["Interpreter<br/>slow"]
  I -->|"method gets warm"| A["C1: quick compile"]
  A -->|"code is truly hot"| B["C2: heavy optimization<br/>full speed"]
  S -->|"hide warm-up"| R["Readiness probe, slow start<br/>CDS/AOT cache"]
```

**3 points to say:**

1. The **JIT** compiles **hot code** to machine code: interpreter → **C1** (fast, light optimization) → **C2** (heavy optimization).
2. A new pod is slow for **tens of seconds to minutes**; reduce it with **readiness probes, slow start, CDS/AOT cache, native image**.
3. Benchmark with **JMH**, never a hand-written timing loop.

## 1. How does tiered compilation work?

| Tier | What it does | When |
|---|---|---|
| Interpreter | executes bytecode one instruction at a time | right at the start |
| C1 | quick compile, light optimization | a method starts getting "warm" |
| C2 | inlining, escape analysis, removing redundant checks | truly hot code |

If a C2 assumption breaks (say a new subclass appears), the JVM **deoptimizes** back to a lower tier.

## 2. How does warm-up affect production?

Right after a deploy, p99 latency can be **several times higher**: code is still interpreted, classes are newly loaded, connection pools and caches are empty. A rolling deploy or autoscaling that sends full traffic to new pods raises timeouts.

Mitigations:
- **Readiness probe** that reports ready only after warm-up (hit the main endpoints, initialize pools).
- **Ramp traffic gradually**: load balancer slow start, canary.
- **CDS/AppCDS** (class data sharing) cuts class loading time.
- **AOT cache** (Project Leyden): Java 24+ preloads and links classes; Java 25 also stores JIT profiles.
- **GraalVM native image** or **CRaC** (checkpoint/restore) for millisecond startup, at the cost of some peak optimization or a more complex build.

## 3. Why do hand-written benchmarks mislead?

- **Dead code elimination**: the JIT drops code whose result is unused.
- **Hoisting**: constant results are moved out of the loop.
- **Mixed measurements**: interpreter time, GC, deoptimization.

Use **JMH**: warm-up iterations, a separate forked JVM, and `Blackhole` to block dead code elimination.

```java
@Benchmark
public void parse(Blackhole bh) { bh.consume(Integer.parseInt("12345")); }
```

## Follow-up questions

- **How do you tell warm-up from a bug?** Track latency by pod age; a spike after every deploy is warm-up.
- **How do container CPU limits matter?** Too low (say 0.5 core) and JIT threads compete with requests, stretching warm-up.
- **How do you see which methods get compiled?** `-XX:+PrintCompilation` or JFR, including deoptimizations.
- **Trap:** "Run the loop 1000 times and average it." Without warm-up and forking, results are often off by an order of magnitude.
