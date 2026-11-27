---
title: "How do G1 and ZGC differ, when would you choose ZGC, and what do you tune in GC?"
level: senior
access: pro
order: 70
tags: [gc, g1, zgc, tuning]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-gc-reachability-generations-references, java-outofmemoryerror-types-memory-leak, jvm-rss-vs-xmx-kubernetes-memory]
---

## Short answer

G1 (the default since Java 9) splits the heap into 1–32 MB regions, collects generationally and prioritises the regions with the most garbage to meet a pause goal (`MaxGCPauseMillis`, default 200 ms); evacuation (copying objects) is still stop-the-world, so pauses grow with the amount of live data. ZGC does almost everything concurrently, including relocating objects, using coloured pointers and load barriers, so pauses stay under 1 ms regardless of heap size. The cost is extra CPU and heap headroom. Pick ZGC (Generational ZGC, Java 21+) when p99 latency matters or heaps reach tens of GB; G1 remains the balanced choice for most services.

## Deep dive

| | G1 | ZGC (generational) |
|---|---|---|
| Pauses | tens to hundreds of ms | typically under 1 ms |
| Throughput | good | roughly 5–15% more CPU |
| Suitable heap | a few GB to ~32 GB | up to many TB |
| Enable | default | `-XX:+UseZGC` (generational by default from Java 23; the only mode since JDK 24) |

### Humongous objects in G1
An object larger than half a region (e.g. a 3 MB array with 4 MB regions) is allocated directly into one or more contiguous old-generation regions. Consequences: wasted region tails, fragmentation, trouble finding contiguous space, and possibly a full GC even when the heap has free space. Spot them with `-Xlog:gc+humongous`; fix with a larger `-XX:G1HeapRegionSize` or by avoiding giant arrays/buffers (stream in chunks).

### What's actually worth tuning
- `-Xms` equal to `-Xmx` on servers: no heap resizing and more predictable behaviour; add `-XX:+AlwaysPreTouch` if startup time allows.
- Choose the GC and a sensible `MaxGCPauseMillis`; don't set it too low (G1 shrinks the young gen and collects constantly).
- Turn on logging: `-Xlog:gc*:file=gc.log:time,uptime`; measure with GC logs and JFR before changing anything.
- In containers use `-XX:MaxRAMPercentage` rather than hard-coded sizes.
Most effective "tuning" is reducing the allocation rate in code.

## Tips & follow-ups

- Bonus points: quote real numbers, e.g. moving to ZGC cut p99 GC pauses from 150 ms to 1 ms at the cost of 8% more CPU.
- Follow-up: "When would you use Parallel GC?" → batch jobs that want maximum throughput and tolerate long pauses.
- Shenandoah is a similar low-pause option in Red Hat/OpenJDK builds.
- **Common misconception:** ZGC "has no pauses, so it's always better". If allocation outpaces collection, ZGC stalls allocating threads; its throughput is also lower than G1's.
