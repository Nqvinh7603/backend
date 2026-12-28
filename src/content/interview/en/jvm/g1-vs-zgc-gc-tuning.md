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

G1 cleans the heap region by region and has to stop the app while it copies objects. ZGC does almost all its work while the app runs and pauses under 1 ms, at the cost of more CPU.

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
3. Measure first; allocating less helps most.

## 1. G1 stops the app to copy objects, ZGC doesn't

The log line `Pause Young (Normal) (G1 Evacuation Pause)` marks the moment G1 stops every thread to copy live objects. The more live objects, the longer the pause, usually tens to hundreds of ms.

ZGC copies objects while the app keeps running, so pauses are usually under 1 ms even on a large heap. It uses about 5–15% more CPU and needs spare heap.

For heaps from a few GB to about 32 GB, stay with G1. If the heap is larger, or p99 matters and G1 pauses too long, try `-XX:+UseZGC`.

## 2. Turn on the GC log before changing any flag

- `-Xlog:gc*:file=gc.log` together with JFR shows how long pauses are and which code allocates most.
- `-Xms` equal to `-Xmx` keeps the heap from resizing.
- `-XX:MaxRAMPercentage` in containers, instead of a fixed number.
- `-XX:MaxGCPauseMillis` is only a goal; set too low, it makes G1 collect constantly.

## 3. Humongous objects take their own regions in G1

With a 4 GB heap, G1 makes about 2,048 regions of 2 MB each. An array of half a region or more (1 MB) is humongous: it goes straight to the old gen, causes fragmentation and can lead to a full GC. Read files in chunks rather than loading a whole file into one `byte[]`.

## Follow-up questions

- **Is G1 always the default?** From JDK 27, yes. Up to JDK 26, a machine with under 2 CPUs or under 1792 MB gets Serial.
- **When is Parallel GC right?** Batch jobs that need maximum throughput and accept long pauses.
- **How many ZGC modes on Java 25?** Only generational (young/old).
- **Trap:** Switch to ZGC with too tight a heap and the app allocates faster than ZGC can collect, so threads still wait (`Allocation Stall`).
