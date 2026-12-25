---
status: hidden
title: "How do G1 and ZGC differ, when would you choose ZGC, and what do you tune in GC?"
level: senior
access: pro
order: 160
subtopic: jvm-internals
tier: extended
tags: [gc, g1, zgc, tuning]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-gc-reachability-generations-references, java-outofmemoryerror-types-memory-leak, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "A service has a 64 GB heap, needs low p99 latency, but G1 pauses for hundreds of ms. What is a sensible choice?"
  options:
    - "G1 with `-XX:MaxGCPauseMillis=1` to force pauses under 1 ms"
    - "Serial GC, since one GC thread means the least overhead and pause"
    - "ZGC, because it costs no CPU and needs no heap headroom"
    - "ZGC: concurrent relocation, pauses under 1 ms, some extra CPU"
  answer: 3
  why: "ZGC does almost all work concurrently, including moving objects, so pauses stay under 1 ms regardless of heap; the price is CPU and spare heap. `MaxGCPauseMillis` is only a goal; G1 still copies objects stop-the-world."
  wrong:
    - "`MaxGCPauseMillis` is only a goal G1 aims for; it still copies objects stop-the-world and cannot be forced to 1 ms."
    - "Serial GC stops the whole app and cleans with one thread; on a 64 GB heap its pauses are far longer than G1's."
    - "ZGC is the right pick, but the reason is wrong: its concurrent work costs extra CPU and needs heap headroom."
---

## Short answer

**G1** (the default) cleans the heap region by region, but copying objects still **stops the app**. **ZGC** works almost entirely **alongside the app**, pausing **under 1 ms**, at the cost of more CPU.

```mermaid
flowchart TD
  S["Pick a GC"] --> P{"p99 latency matters<br/>or heap tens of GB?"}
  P -->|"No"| G["G1 default<br/>balanced"]
  P -->|"Yes"| Z["ZGC<br/>pause under 1 ms"]
  Z --> C["Pay extra CPU<br/>and heap headroom"]
  G --> M["Measure GC log, JFR<br/>then tune"]
  C --> M
```



**3 points to say:**

1. G1 is the balanced default.
2. ZGC pauses under 1 ms, fits big heaps.
3. Measure first; fewer allocations win most.

## 1. How do G1 and ZGC differ?

Like cleaning a house: G1 sends everyone outside for a few minutes, ZGC cleans while people keep living there.

| Aspect | G1 | ZGC |
|---|---|---|
| Pause | tens to hundreds of ms | usually under 1 ms |
| CPU | good | about 5–15% more |
| Heap size | a few GB to ~32 GB | up to many TB |
| Enable | always the default from JDK 27; up to JDK 26 only with ≥ 2 CPUs and ≥ 1792 MB, otherwise Serial | `-XX:+UseZGC` |

G1 pauses grow with the amount of live objects it has to copy.

## 2. What should you tune?

- **`-Xms` equal to `-Xmx`**: the heap doesn't resize, so behavior is predictable.
- **Turn on logs**: `-Xlog:gc*:file=gc.log` and measure with JFR before changing anything.
- **Containers**: `-XX:MaxRAMPercentage` instead of a fixed number.
- **`MaxGCPauseMillis`** too low makes G1 collect constantly.

## 3. What is a humongous object?

An object larger than half a region (a multi-MB array) is allocated separately in the old gen, causing fragmentation and possibly a full GC. Fix: read data in chunks instead of one huge buffer.

## Follow-up questions

- **When is Parallel GC right?** Batch jobs that need maximum throughput and accept long pauses.
- **How many ZGC modes on Java 25?** Only generational (young/old).
- **Trap:** "ZGC never pauses, so it is always better." If allocation outpaces collection, threads stall; throughput is also lower than G1.
