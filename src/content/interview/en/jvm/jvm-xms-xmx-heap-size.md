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

`-Xms` is the heap at startup and `-Xmx` is its ceiling. Set neither and the ceiling is 1/4 of the RAM the JVM sees, which in a container means the memory limit.

| Flag | Meaning | Default |
|---|---|---|
| `-Xms` | heap at startup | 1/64 of RAM |
| `-Xmx` | maximum heap | 1/4 of RAM |
| `-Xss` | stack per thread | 1 MB (Linux x64) |
| `-XX:MaxRAMPercentage` | heap ceiling as % of RAM | 25 |

**3 points to say:**

1. Xms is the start, Xmx is the heap ceiling.
2. Not set: the ceiling is 1/4 of RAM.
3. The process is always bigger than Xmx.

## 1. Set the heap ceiling for an app in a container

With no flags in a 1 GB container, `java -jar app.jar` gets at most 256 MB of heap. The app can fail with `OutOfMemoryError: Java heap space` while the container still has RAM left. Set the ceiling in one of two ways:

```bash
java -Xms512m -Xmx512m -jar app.jar        # fixed 512 MB heap
java -XX:MaxRAMPercentage=75 -jar app.jar  # container: heap ceiling = 75% of the limit
```

For containers pick the second, because the heap follows when the limit is raised.

## 2. Leave RAM for memory outside the heap

The JVM also needs room for metaspace, each thread's stack, the code cache and native buffers. Set Xmx to the whole limit and the total goes over it, so the kernel kills the process. Kubernetes records `OOMKilled`, and the Java log has no error at all.

Start with a heap of about 50–75% of the limit. Lean towards 50% if the app has many threads or uses a lot of native buffers.

## 3. When to set Xms equal to Xmx

On a server running a single service, set them equal so the heap doesn't grow and shrink with load. On a busy dev machine, keep Xms small to save RAM.

## Follow-up questions

- **How do you see the values in use?** `jcmd <pid> VM.flags` for a running app; `java -XX:+PrintFlagsFinal -version | grep MaxHeapSize` for the default.
- **Out of heap, so just raise Xmx?** Only if you are sure there is no memory leak. With a leak, raising it only delays the error.
- **Trap:** Xmx of 2 GB in a container limited to exactly 2 GB will be killed sooner or later, since the process is always bigger than its heap. See [Why is the JVM's RSS bigger than -Xmx?](https://steelreed.com/en/interview/jvm/jvm-rss-vs-xmx-kubernetes-memory/).
