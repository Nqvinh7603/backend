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

Hardware keeps **cache lines** coherent, but it doesn't stop **the JIT keeping a variable in a register** or **reordering instructions**, so you still need **`volatile`**. **False sharing**: two different variables **share one 64-byte cache line**.

```mermaid
flowchart TD
  C1["Core 1 writes a"] -->|"invalidate"| L["64-byte cache line<br/>holds a and b"]
  C2["Core 2 writes b"] -->|"invalidate"| L
  L --> P["Line bounces<br/>between cores"]
  P -->|"fix"| F["Padding, @Contended,<br/>LongAdder"]
```

**3 points to say:**

1. `volatile` handles visibility and ordering.
2. False sharing is slow though no data is shared.
3. Fix only when a profiler points to it.

## 1. What breaks without `volatile`?

```java
boolean running = true;               // no volatile
while (running) { work(); }           // the JIT may read running once and loop forever
volatile boolean running = true;      // every read sees the latest value
```

## 2. What does false sharing look like?

Like two people writing different lines on the same sheet of paper: every time one writes, the sheet must pass to the other.

- Two threads each increment their own `long` field, but the fields sit side by side.
- Each write bounces the whole cache line between cores, so it's unusually slow.
- There's no race and no lock, just a shared "sheet".

## 3. How do you fix it?

- Use `LongAdder` for counters many threads write.
- `@Contended` or padding to put fields on separate lines.
- Only when a profiler shows it's the bottleneck.

## Follow-up questions

- **How big is a cache line?** Usually 64 bytes on common x86 and ARM.
- **Can you use `@Contended` directly?** Outside the JDK it needs `-XX:-RestrictContended`.
- **Trap:** "With cache coherence you don't need `volatile`." Coherence doesn't stop the JIT caching variables or reordering.
