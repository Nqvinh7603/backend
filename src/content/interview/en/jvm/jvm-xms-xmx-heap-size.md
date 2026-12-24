---
title: "What are -Xms and -Xmx? How much heap does the JVM take if you set neither?"
level: junior
access: pro
order: 120
subtopic: jvm-internals
tags: [jvm-memory, heap, jvm-flags]
related: [jvm-runtime-memory-areas, jvm-rss-vs-xmx-kubernetes-memory, jvm-garbage-collector-basics]
quiz:
  question: "A machine has 4 GB of RAM and runs `java -jar app.jar` with no flags. Roughly what is the default maximum heap?"
  options:
    - "Unlimited; the heap grows until the machine runs out of RAM"
    - "A fixed 256 MB on every machine"
    - "About 1 GB, i.e. 1/4 of the RAM the JVM sees"
    - "Exactly 4 GB, because the JVM grabs all RAM at startup"
  answer: 2
  why: "Without `-Xmx` the default maximum heap is 1/4 of the RAM the JVM sees (the memory limit in a container). The heap never grows past it; needing more gives `OutOfMemoryError`."
  wrong:
    - "The heap always has a cap, even without `-Xmx`; hitting it gives `OutOfMemoryError`, not a machine out of RAM."
    - "The default cap is derived from the RAM the JVM sees, so it differs from machine to machine."
    - "The JVM does not grab all RAM at startup; the heap starts small and grows only up to the 1/4 cap."
---

## Short answer

**`-Xms`** is the heap **at startup**, **`-Xmx`** is the **maximum** heap. If you set neither, the default ceiling is **1/4 of the RAM** the JVM sees (the memory limit in a container).

| Flag | Meaning | Default |
|---|---|---|
| `-Xms` | heap at startup | 1/64 of RAM |
| `-Xmx` | maximum heap | 1/4 of RAM |
| `-Xss` | stack per thread | 1 MB (64-bit Linux) |
| `-XX:MaxRAMPercentage` | heap ceiling as % of RAM | 25 |

**3 points to say:**

1. Xms is the start, Xmx is the heap ceiling.
2. Not set: the ceiling is 1/4 of RAM.
3. The process is always bigger than Xmx.

## 1. How do you set them?

Like renting a warehouse: `-Xms` is the space you rent now, `-Xmx` is the most the owner lets you expand to.

```bash
java -Xms512m -Xmx512m -jar app.jar        # fixed 512 MB heap
java -XX:MaxRAMPercentage=75 -jar app.jar  # container: heap ceiling = 75% of the limit
```

## 2. Should Xms equal Xmx?

- **A server running one service**: usually yes, so the heap does not grow and shrink as load changes.
- **A dev machine running many things**: keep Xms small to save RAM.
- Needing more heap than Xmx: `OutOfMemoryError: Java heap space`.

## 3. Can you set Xmx to all of the RAM?

- No. Besides the heap, the JVM uses metaspace, a stack per thread, the code cache and native buffers.
- In a container, a process over the memory limit is killed (OOMKilled) before Java can report anything.
- A safe mark: heap at about 50–75% of RAM or the limit.

## Follow-up questions

- **How do you see the values in use?** `java -XX:+PrintFlagsFinal -version | grep MaxHeapSize`, or `jcmd <pid> VM.flags` for a running app.
- **Out of heap, so just raise Xmx?** Only if you are sure it is not a memory leak; with a leak, raising it only delays the error.
- **Trap:** "Xmx 2 GB means the process uses at most 2 GB." The process is always bigger; see [Why is the JVM's RSS bigger than -Xmx?](https://steelreed.com/en/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).
