---
title: "Upgrading Java 21 to 25: AOT cache, compact object headers, no more pinning, and Stream Gatherers"
description: "What moving from Java 21 to Java 25 LTS buys you at runtime: virtual threads no longer pinned by synchronized (JEP 491), an AOT cache for faster startup (JEP 483, 514, 515), compact object headers for a smaller heap (JEP 519), Stream Gatherers (JEP 485); which JVM flags are gone, an upgrade order backed by measurements, and how to review a JDK bump PR written by AI."
coverIcon: "si:openjdk"
date: 2026-12-09
area: java-core
level: mid
access: free
kind: practice
series: backend-advanced
tags: [java-25, java-21, jvm, aot-cache, virtual-threads, java-migration]
---

:::summary
```mermaid
flowchart TD
  A["Java 21 LTS"] --> B["Switch JDK, run tests"]
  B --> C["Canary: measure startup, heap, p99"]
  C --> D["Turn on flags one by one: AOT cache, compact headers"]
  D --> E["Adopt new APIs: Gatherers, ScopedValue"]
```

- Java 25 (9/2025) is the LTS after 21. The main gains are at runtime, with almost no code changes.
- Since JDK 24 (JEP 491), `synchronized` no longer pins virtual threads; native calls still do.
- **AOT cache** (JEP 483, 514): one training run, then every later start is faster; a different JDK or classpath means the cache is ignored.
- **Compact object headers** (JEP 519): object headers shrink from 12 to 8 bytes; turn on with `-XX:+UseCompactObjectHeaders`, off by default in Java 25 (on by default only from Java 27, JEP 534).
- What breaks is old JVM flags and libraries that call `sun.misc.Unsafe`, not syntax.

**Read on if:** your service runs on Java 21 and you plan to move to 25, or AI just opened a "bump JDK" PR for you to review.
:::

## 1. The problem

A Spring Boot service runs on Java 21 on Kubernetes. A new pod takes **9 seconds** to become ready, so autoscaling lags behind traffic spikes. The 2 GB heap is mostly small objects. The team once enabled virtual threads, then turned them off because an old driver blocked on I/O inside `synchronized`.

## 2. Key idea

Moving to 25 is nothing like moving to 17: no `javax` to `jakarta` rename, and old syntax still runs. The value is in the runtime. Upgrade in order: switch the JDK, run the tests, canary with measurements, then turn on **one flag at a time** so you know which one helped.

| Change | Release | What you get | What to do |
| --- | --- | --- | --- |
| `synchronized` no longer pins virtual threads (JEP 491) | 24 | virtual threads work again for old code | nothing |
| AOT cache (JEP 483, 514, 515) | 24–25 | faster startup and warmup | add a training step to the image build |
| Compact object headers (JEP 519) | 25 | smaller objects, smaller heap | turn on the flag, measure |
| Stream Gatherers (JEP 485) | 24 | custom intermediate ops: batches, windows, parallel calls | adopt gradually |
| ScopedValue (JEP 506) | 25 | immutable context instead of `ThreadLocal` | adopt gradually |
| ZGC is generational only (JEP 490) | 24 | `-XX:+UseZGC` is already generational | drop `-XX:+ZGenerational` |

### 2.1 Which flag, and when?

| Flag | Use when | Don't use when |
| --- | --- | --- |
| AOT cache | startup time hurts autoscaling or deploys | you don't build a fixed image (JDK or jars change at run time) |
| Compact object headers | the heap holds many small objects and GC runs often | you have no heap and p99 numbers from before |
| Virtual threads | I/O-bound work, code whose `synchronized` made you turn them off | pure CPU work, or blocking inside native calls (JNI) |

## 3. In Java

Stream Gatherers add intermediate operations you used to hand-write as `for` loops.

```java
// 100 product ids, at most 10 calls at a time, results keep their order
List<Price> prices = ids.stream()
    .gather(Gatherers.mapConcurrent(10, id -> priceClient.get(id)))   // one virtual thread per element
    .toList();

// Group events into batches of 500 for batch writes
events.stream()
    .gather(Gatherers.windowFixed(500))
    .forEach(batch -> repo.saveAll(batch));

Stream.of(1, 2, 3, 4).gather(Gatherers.windowSliding(2)).toList();      // [[1, 2], [2, 3], [3, 4]]
Stream.of(1, 2, 3).gather(Gatherers.scan(() -> 0, Integer::sum)).toList(); // [1, 3, 6]
```

Compact object headers measured on JDK 25: `record Point(int x, int y)` drops from 24 to 16 bytes per object. Other languages: Go has no per-object header like this; .NET spends 16 bytes per object on 64-bit (object header plus method table pointer).

::::deep[AOT cache in a Dockerfile]
```dockerfile
# Train inside the image you actually run: same JDK build, same jar
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar app.jar
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-jar", "app.jar"]
```
- JDK 24 needs two steps (`-XX:AOTMode=record`, then `-XX:AOTMode=create`); JDK 25 folds them into one flag, `-XX:AOTCacheOutput` (JEP 514), and also stores method profiles for the JIT (JEP 515).
- The cache works only with the **same JDK build** and the **same classpath** (jars only, same order). On a mismatch the JVM prints a few `[aot]` lines at startup and carries on **without the cache**; it does not stop.
- In a CI smoke test, run with `-XX:AOTMode=on`: if the cache can't be loaded, the JVM stops right away.
- JEP 483 reports Spring PetClinic starting about 40% faster. Measure your own app.
::::

## 4. Working with AI

**Hand to AI:** switching the base image and toolchain, finding outdated JVM flags, adding the AOT training step to the Dockerfile, running the full test suite.

**Check in the PR AI writes:**

- [ ] No old flags left: `-XX:+ZGenerational`, `-Djava.security.manager` (the Security Manager is permanently disabled since JDK 24).
- [ ] The startup log has no `sun.misc.Unsafe` warning; if it does, upgrade the library that prints it.
- [ ] The AOT training step runs in the same image as production; `-Xlog:aot` shows the cache was loaded.
- [ ] Every new flag has before and after numbers: time to ready, heap after GC, p99.
- [ ] No `--enable-preview` reaches production unless the team agreed to use preview APIs.

## 5. Exercises

### Exercise 1: The AOT cache does nothing

After adding an AOT cache, pods still take 9.0 seconds (9.1 before). The log shows `[aot] shared class paths mismatch`. The Dockerfile trains in a build stage on `eclipse-temurin:25-jdk` with `-cp target/classes:target/lib/*`, while production runs `java -jar app.jar` on `eclipse-temurin:25-jre`, pulled fresh every week. Find the cause and a way to stop it from happening again.

::::deep[Solution to Exercise 1]
- The training classpath (a `target/classes` directory) differs from the runtime one (`app.jar`); the cache requires jars only, in the same order.
- The JDK build may differ too: build and runtime are two images, and the `25-jre` tag moves every week.
- By default the JVM only logs it and carries on without the cache, so it is easy to miss.
- Fix: train in the runtime stage itself with the same `java -jar app.jar` command; pin the base image by digest. Add a smoke test with `-XX:AOTMode=on` so CI goes red when the cache can't be loaded.
::::

## Summary

- Moving to 25 is mostly a runtime win; switch the JDK first, then turn on flags one at a time, each with numbers.
- JDK 24+ ends pinning from `synchronized`; native calls still pin.
- The AOT cache needs the same JDK build and classpath, or the JVM just logs it and runs without the cache.
- Compact object headers are off by default; turn them on when the heap holds many small objects.
- Gatherers: `mapConcurrent`, `windowFixed` and `scan` replace hand-written `for` loops.

Read more: [Java 17, 21 and 25 for the backend](/en/posts/java-17-21-record-sealed-pattern-matching).

## Useful phrases for interviews

- "We move from one LTS to the next, 21 to 25, and treat it as a runtime upgrade."
- "JDK 24 removed pinning on synchronized, so we could turn virtual threads back on."
- "The AOT cache comes from a training run inside the same image; on a mismatch it's silently ignored."
- "We turn on one JVM flag per release and compare startup, heap after GC and p99."
