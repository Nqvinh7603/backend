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

The JIT compiles frequently run code to machine code: interpreter, then C1, then C2. That is why a freshly started service is slow at first, and why a hand-written benchmark easily measures that phase too.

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

## 1. The JIT moves a method from the interpreter to C1, then C2

Right after a deploy, an endpoint can be several times slower than usual and then speed up without anyone touching it. At startup the JVM executes bytecode one instruction at a time in the interpreter and counts how often each method is called.

Once a method has been called enough, C1 quickly compiles it to machine code with light optimization. If it stays busy, C2 compiles it again with heavier optimization, guided by data collected while it ran.

## 2. Softening warm-up during a deploy

- Let the readiness probe report ready only after the app has called its main endpoints.
- Ramp traffic up to new pods with slow start or a canary.
- Use the AOT cache (Java 24+) to avoid loading classes from scratch; Java 25 also stores JIT profiles in it.

If startup has to take milliseconds, consider GraalVM native image. The price is longer builds.

## 3. JMH keeps warm-up out of the benchmark result

A loop timed with `System.nanoTime()` includes the runs that were still interpreted. The JIT may also remove code whose result nobody uses, and then you are timing an empty loop. JMH runs warm-up separately, and `Blackhole` consumes the result so the code isn't removed:

```java
@Benchmark
public void parse(Blackhole bh) { bh.consume(Integer.parseInt("12345")); }
```

## Follow-up questions

- **How do you tell warm-up from a bug?** Latency that rises right after every deploy and then settles is usually warm-up.
- **What does a low CPU limit do?** JIT threads compete with requests for CPU, so warm-up takes longer.
- **Trap:** Averaging a loop of 1,000 runs still counts the ones the JIT hadn't compiled yet, so the result can be off several times over.
