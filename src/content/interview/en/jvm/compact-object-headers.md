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

Every object has a header made of a mark word and a class pointer. Compact object headers (JEP 519) fold both into 8 bytes. Off by default in JDK 25, on by default from JDK 27.

| | JDK 25 default | Compact |
| --- | --- | --- |
| Header | 12 bytes | 8 bytes |
| `record Point(int x, int y)` | 24 bytes | 16 bytes |
| How to enable | | `-XX:+UseCompactObjectHeaders` |

**3 points to say:**

1. Small objects gain the most.
2. JDK 25: no longer experimental.
3. Turn it on in a canary; measure heap and p99.

## 1. `Point` goes from 24 to 16 bytes

Add up a `Point` with two `int`s: a 12-byte header and 8 bytes of data make 20. The JVM aligns objects to a multiple of 8, so it takes 24. With an 8-byte header the total is exactly 16. Measuring 5 million `Point`s on JDK 25 gives the same result, about 40 MB less.

Some small objects don't shrink. An `Integer` has 4 bytes of data: 12 + 4 = 16 before, and 8 + 4 = 12 after, which is aligned back up to 16. For a byte array of a few KB, saving a few bytes hardly matters.

When the heap fills more slowly, GC runs less often and uses less CPU.

## 2. Turning the flag on in JDK 25 needs before and after numbers

Record heap after GC, GC frequency and p99 with the flag off, then enable it on one canary instance and compare. Without the earlier numbers you can't tell whether it helped.

JDK 21–23 don't have the flag, and in JDK 24 it was experimental. If a library computes field offsets with `Unsafe` assuming a 12-byte header, test carefully, because a wrong offset reads and writes the wrong place in memory.

## Follow-up questions

- **How do you turn it off in JDK 27?** JEP 534 makes it the default; use `-XX:-UseCompactObjectHeaders` to disable it.
- **Does it affect `hashCode` or `synchronized`?** Behavior is the same; only the bit layout inside the header changes.
- **Trap:** Don't take the one-third saving on `Point` and promise it for the whole heap. An app full of large arrays saves very little, and cutting `-Xmx` by that number can cause an OOM.
