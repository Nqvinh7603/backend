---
status: hidden
title: "What is the JIT, and how does it affect benchmarks and freshly started services?"
level: senior
access: pro
order: 170
subtopic: jvm-internals
tier: extended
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
  wrong:
    - "GC does not explain code getting faster with each call, and `System.gc()` does not warm up code."
    - "A faster machine is still slow on the first calls, because the code is still running in the interpreter."
    - "A class is loaded only once; more `nanoTime` calls still mix the warm-up phase into the result."
---

## Short answer

The **JIT** compiles **frequently run code** to optimized machine code: interpreter → **C1** → **C2**. So a fresh service **is slow at first**, and hand-written benchmarks **measure wrong**.

```mermaid
flowchart TD
  S["New pod starts"] --> I["Interpreter<br/>slow"]
  I -->|"method gets warm"| A["C1: quick compile"]
  A -->|"code is truly hot"| B["C2: heavy optimization<br/>full speed"]
  S -->|"hide warm-up"| R["Readiness probe, slow start<br/>CDS/AOT cache"]
```



**3 points to say:**

1. Hot code compiles in steps: C1, then C2.
2. New pods are slow; use readiness probes, AOT cache.
3. Benchmark with JMH.

## 1. How does the JIT work?

Like a new hire: at first they follow the manual step by step (interpreter); after enough repetitions they know it by heart and work fast (machine code).

| Tier | Does | When |
|---|---|---|
| Interpreter | runs bytecode one instruction at a time | at first |
| C1 | compiles fast, light optimization | a method gets "warm" |
| C2 | heavy optimization | code is really hot |

## 2. How does warm-up hit production?

Right after a deploy, latency can be several times higher. To reduce it:

- A **readiness probe** reports ready only after calling the main endpoints once.
- **Ramp traffic up** to new pods (slow start, canary).
- **AOT cache** (Java 24+, Java 25 also stores JIT profiles) to preload classes.
- GraalVM native image when startup must take milliseconds.

## 3. Why do hand-written benchmarks lie?

The JIT may drop code whose result nobody uses, and the first runs are still interpreted. **JMH** handles warm-up and prevents dropped code:

```java
@Benchmark
public void parse(Blackhole bh) { bh.consume(Integer.parseInt("12345")); }
```

## Follow-up questions

- **Warm-up or a bug?** High latency that repeats right after every deploy and then goes away is warm-up.
- **What does a low CPU limit do?** JIT threads compete with requests for CPU, so warm-up takes longer.
- **Trap:** "Looping 1,000 times and averaging is enough." Without warm-up the result can be off by many times.
