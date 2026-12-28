---
status: hidden
title: "CPUs already have cache coherence, so why does Java still need volatile? What is false sharing?"
level: senior
access: pro
order: 270
subtopic: shared-state
tier: extended
tags: [cpu-cache, volatile, memory-model, performance]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, java-high-cpu-hang-troubleshooting, volatile-happens-before]
quiz:
  question: "Two threads each increment only their own `long` field, but the two fields sit next to each other in one object. The benchmark is unexpectedly slow. Most likely cause?"
  options:
    - "A race condition: the threads overwrite each other's values"
    - "Missing `volatile`, so the JIT keeps the fields in registers"
    - "The threads contend for the monitor of the owning object"
    - "False sharing: both fields share one 64-byte cache line"
  answer: 3
  why: "The variables are different but share a cache line, so every write bounces the line between cores. There is no race since each thread writes its own field, and no lock is involved; fix with padding, `@Contended` or `LongAdder`."
  wrong:
    - "Each thread writes only its own field, so nothing is overwritten. The result is correct, just slow."
    - "Keeping a field in a register only makes it faster. Adding `volatile` would make every write more expensive."
    - "There is no `synchronized` in the code, and a plain field write takes no monitor."
---

## Short answer

Cache coherence keeps cache lines in sync between cores. It doesn't stop the JIT keeping a variable in a register or reordering instructions, so you still need `volatile`. False sharing is two variables on one line.

```mermaid
flowchart TD
  C1["Core 1 writes a"] -->|"invalidate"| L["64-byte cache line<br/>holds a and b"]
  C2["Core 2 writes b"] -->|"invalidate"| L
  L --> P["Line bounces<br/>between cores"]
  P -->|"fix"| F["Padding, @Contended,<br/>LongAdder"]
```

**3 points to say:**

1. `volatile` handles visibility and ordering.
2. False sharing: different variables, same line, still slow.
3. Fix it only when a profiler points there.

## 1. Without `volatile`, the loop misses `running = false`

```java
boolean running = true;                        // field, no volatile
void loop() { while (running) { work(); } }    // may loop forever
void stop() { running = false; }
// fix: volatile boolean running = true;
```

Thread A runs `loop()`, thread B calls `stop()`, and A may still never stop. The JIT sees nothing in the loop that changes `running`, so it may read it once and keep using that value. With `volatile`, A has to read again on every pass and sees the new value.

## 2. Two adjacent `long` fields fight over one cache line

Fields `a` and `b` sit side by side in one object, 8 bytes each, so they usually share a 64-byte line. Core 1 only increments `a`, core 2 only increments `b`. Each time core 1 writes `a`, core 2's copy of the whole line is invalidated and core 2 must fetch it again before writing `b`, and the same happens in the other direction.

The final result is still right, since nobody overwrites anybody, and there is no lock. The program is just unusually slow.

## 3. `LongAdder` and `@Contended` put variables on separate lines

For a counter that many threads write, use `LongAdder`: it splits the count into cells that already sit on separate lines. For your own fields, use `@Contended` or padding, which makes the object bigger. So do it only when a profiler shows this is the slow spot.

## Follow-up questions

- **How big is a cache line?** Usually 64 bytes on x86 and many ARM chips; Apple M chips use 128.
- **Can you use `@Contended` directly?** Outside the JDK it needs `-XX:-RestrictContended`, and the `jdk.internal.vm.annotation` package must be exported.
- **Trap:** Drop `volatile` because you trust cache coherence, and the code may work in dev and then hang in production once the JIT has optimized the loop.
