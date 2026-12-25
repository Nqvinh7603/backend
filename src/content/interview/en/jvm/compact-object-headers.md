---
status: hidden
title: "What are compact object headers in Java 25, how much do they save, and should you turn them on?"
level: senior
access: pro
order: 180
subtopic: jvm-internals
tier: extended
tags: [jvm, object-header, memory, java-25, jep-519]
posts: [nang-java-21-len-25, jvm-vung-nho-va-classloader]
related: [jvm-runtime-memory-areas, g1-vs-zgc-gc-tuning, aot-cache-jvm-startup]
quiz:
  question: "JDK 25, 64-bit, compressed class pointers on. How many bytes does a `record Point(int x, int y)` take with `-XX:+UseCompactObjectHeaders`?"
  options:
    - "24 bytes, because the flag only changes how GC scans objects"
    - "16 bytes: an 8-byte header plus two 4-byte ints"
    - "12 bytes: a 4-byte header plus two ints"
    - "32 bytes, because objects align to 16 bytes"
  answer: 1
  why: "By default the header is 12 bytes (8-byte mark word + 4-byte compressed class pointer); with 8 bytes of data that's 20, aligned up to 24. Compact headers fold the class pointer into the mark word, leaving 8 bytes, so 8 + 8 = 16."
  wrong:
    - "24 bytes is the size with the flag off (12-byte header). The flag shrinks the header to 8 bytes, so the object does get smaller."
    - "The compact header is 8 bytes, not 4, and object sizes are aligned to a multiple of 8, so 12 is not possible."
    - "Objects align to 8 bytes by default, and 8 + 8 = 16 is already aligned, so no padding is added."
---

## Short answer

Every object has a **header** (mark word plus class pointer). **Compact object headers** (JEP 519, Java 25) fold it into **8 bytes instead of 12**. **Off** by default in JDK 25, **on** from JDK 27.

| | JDK 25 default | Compact |
| --- | --- | --- |
| Header | 12 bytes | 8 bytes |
| `record Point(int x, int y)` | 24 bytes | 16 bytes |
| How to enable | | `-XX:+UseCompactObjectHeaders` |

**3 points to say:**

1. Biggest win for small objects: DTOs, map entries.
2. JDK 25: a regular flag, no longer experimental.
3. Turn it on in a canary; measure heap and p99.

## 1. How much does it save?

Like packaging: a thinner box helps small items the most.

- Measured on JDK 25: 5 million `Point`s drop from about 24 to 16 bytes per object (a third less).
- Large objects (byte arrays of a few KB) barely change.
- A heap that fills more slowly means fewer GCs and less GC CPU.

## 2. When to hold off?

- You have no baseline numbers: you won't know whether it helped.
- You run JDK 21–23: the flag doesn't exist; on JDK 24 it was experimental.
- A library computes field offsets with `Unsafe` assuming a 12-byte header: test carefully.

## Follow-up questions

- **Is it on by default?** Not in JDK 25; from JDK 27 (JEP 534) it is, and `-XX:-UseCompactObjectHeaders` turns it off.
- **Does it affect `hashCode` or `synchronized`?** Behavior is the same; only the bit layout inside the header changes.
- **Trap:** "Smaller headers cut the heap by a third." Only small objects gain that much; an app full of large arrays saves little.
