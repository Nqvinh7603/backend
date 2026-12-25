---
title: "Opening a heap dump in Eclipse MAT: what are shallow heap, retained heap and the dominator tree, and how do you find what is leaking?"
level: mid
access: pro
order: 330
subtopic: production-troubleshooting
tier: extended
tags: [memory-leak, heap-dump, eclipse-mat, troubleshooting]
posts: [garbage-collector-g1-zgc-va-oom, jvm-vung-nho-va-classloader]
related: [thread-dump-heap-dump-basics, java-memory-leak-basics, java-outofmemoryerror-types-memory-leak, inner-class-lambda-memory-leak]
quiz:
  question: "In MAT, the `PriceCache` object has a shallow heap of 24 bytes but a retained heap of 1.3 GB. What does it mean?"
  options:
    - "MAT is wrong, a 24-byte object cannot take 1.3 GB"
    - "If `PriceCache` were collected, the 1.3 GB that only it keeps alive would be freed: suspect number one"
    - "`PriceCache` was already collected but the memory has not gone back to the OS"
    - "1.3 GB is the total of all `PriceCache` instances"
  answer: 1
  why: "Shallow is the object's own size. Retained is the memory freed if that object were collected, i.e. what only it keeps alive. Large retained with small shallow is the sign of a map or cache holding data."
  wrong:
    - "The two numbers measure different things: shallow is the object alone, retained is everything only it keeps alive."
    - "Retained is what would be freed if it were collected, so right now it is alive and holding the 1.3 GB."
    - "Retained heap is per object, not summed per class; per-class totals are in the histogram."
---

## Short answer

**Retained heap** is the memory freed if an object were collected. Open the **dominator tree**, sort by retained, then check the **path to GC roots** to see **who is holding** it.

```mermaid
flowchart TD
  D["Heap dump .hprof"] --> L["Leak Suspects:<br/>a quick hint"]
  D --> T["Dominator tree<br/>sorted by retained"]
  T --> P["Path to GC roots<br/>excluding weak, soft refs"]
  P --> F["Find the owner: static map,<br/>ThreadLocal, listener"]
```

**3 points to say:**

1. Look at retained, not shallow.
2. The dominator tree finds the biggest holder.
3. The path to GC roots shows why.

## 1. Shallow vs retained

Like a key ring: the ring itself is light, but holding it means holding every key on it.

| | Shallow heap | Retained heap |
|---|---|---|
| Measures | the object's own header and fields | every object alive only because of it |
| `HashMap` with 2 million entries | a few dozen bytes | can be gigabytes |

**Dominator**: X dominates Y if every path from a GC root to Y goes through X.

## 2. Steps in MAT

1. `jcmd <pid> GC.heap_dump /tmp/app.hprof` (live objects only).
2. **Dominator tree**, sorted by retained: usually a huge map or list.
3. **Path to GC roots → exclude weak/soft references**: the holding chain, e.g. `PriceCache` → `static MAP`.
4. Slow leak: take **two dumps a few hours apart** and compare histograms.

## 3. Common holding paths

| Path to GC roots | Cause |
|---|---|
| `class X` → `static` field | unbounded cache |
| `Thread` → `threadLocals` → `Entry.value` | `ThreadLocal` without `remove()` in a thread pool |
| `EventPublisher` → `listeners` | listeners registered and never removed |
| old `ClassLoader` → app classes | classloader leak after a redeploy |

## Follow-up questions

- **Dump bigger than your laptop's RAM?** Run MAT headless (`ParseHeapDump.sh`) on a bigger machine.
- **Does taking a dump hurt prod?** The JVM pauses while writing: pull the instance from the load balancer first; the file holds sensitive data.
- **Trap:** "The class with the most instances is the culprit." Millions of `String` and `byte[]` are just victims; find the object **holding** them.
