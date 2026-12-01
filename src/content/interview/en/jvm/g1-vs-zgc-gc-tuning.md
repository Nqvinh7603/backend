---
title: "How do G1 and ZGC differ, when would you choose ZGC, and what do you tune in GC?"
level: senior
access: pro
order: 140
subtopic: jvm-internals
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
---

## Short answer

**G1** (default since Java 9) splits the heap into **regions** (1–32 MB picked by default; since JDK 18 `-XX:G1HeapRegionSize` can go up to 512 MB) and prioritizes the regions with **the most garbage**, but copying objects is still **stop-the-world**. **ZGC** does almost everything **concurrently**, including moving objects, so **pauses stay under 1 ms**; the price is extra CPU and heap headroom.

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

1. **G1**: default, balanced; pauses grow with the amount of **live objects**; **humongous objects** cause fragmentation.
2. **ZGC**: pauses **under 1 ms** regardless of heap size; choose it when **p99 latency** matters or the heap is tens of GB.
3. **Measure first** (GC log, JFR), tune second; **reducing allocation** is the biggest win.

## 1. How do G1 and ZGC differ?

| Criterion | G1 | ZGC (generational) |
|---|---|---|
| Pauses | tens to hundreds of ms | usually under 1 ms |
| Throughput | good | about 5–15% extra CPU |
| Suitable heap | a few GB to ~32 GB | up to many TB |
| Mechanism | regions + stop-the-world evacuation | colored pointers + load barriers |
| Enable | default | `-XX:+UseZGC` |

G1 pauses **grow with the amount of live data** it has to copy. The pause target is `MaxGCPauseMillis`, 200 ms by default.

## 2. What are humongous objects in G1?

Objects **larger than half a region** (e.g. a 3 MB array with 4 MB regions) are allocated straight into one or more contiguous old-gen regions.

- **Consequences**: wasted region tails, fragmentation, trouble finding contiguous space, possibly a full GC while the heap still has room.
- **Detect**: the `-Xlog:gc+humongous` log.
- **Fix**: a larger `-XX:G1HeapRegionSize`, or avoid huge buffers (read streams in chunks).

## 3. What is actually worth tuning?

- **`-Xms` equal to `-Xmx`** on servers: no heap resizing, predictable behavior; add `-XX:+AlwaysPreTouch` if startup time allows.
- **A sensible `MaxGCPauseMillis`**: too low and G1 shrinks the young gen and collects constantly.
- **Enable logging**: `-Xlog:gc*:file=gc.log:time,uptime`; measure with GC logs and JFR before tuning.
- **Containers**: use `-XX:MaxRAMPercentage` instead of hard numbers.

The most effective tuning is usually **reducing the allocation rate** in code.

## Follow-up questions

- **How do you quote numbers?** For example: moving to ZGC cut p99 GC pause from 150 ms to 1 ms, with CPU up 8%.
- **When do you use Parallel GC?** Batch jobs that want maximum throughput and accept long pauses.
- **Other low-pause options?** Shenandoah, available in Red Hat/OpenJDK builds.
- **Trap:** "ZGC has no pauses, so it's always better." If allocation outpaces collection, ZGC stalls allocating threads; throughput is also lower than G1.

::::deep[Generational ZGC versions]
- Generational ZGC arrived in Java 21.
- Java 23 ([JEP 474](https://openjdk.org/jeps/474)): `-XX:+UseZGC` runs in generational mode by default.
- Since JDK 24 ([JEP 490](https://openjdk.org/jeps/490)): the non-generational mode was removed; only generational remains.
::::
