---
title: "Upgrading Java 21 to 25: AOT cache, compact object headers, no more pinning, and Stream Gatherers"
description: "Pods take 9 seconds to become ready, a 2 GB heap is full of small objects, and virtual threads had to be switched off again. How moving from Java 21 to 25 deals with each of these, in what order, and where it tends to break."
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
Going from Java 21 to 25 needs almost no code changes; what you gain is in the JVM. Switch the JDK and let it run well first, then turn on the AOT cache and compact object headers one at a time, with measurements. What usually breaks is old JVM flags and libraries that call `sun.misc.Unsafe`. The AOT cache is easy to turn on without any effect, because the JVM runs as usual when it can't use the cache.
:::

A Spring Boot service runs on Java 21 in Kubernetes. A new pod needs 9 seconds before it can take requests, so autoscaling is always late when the load jumps. The 2 GB heap is mostly small objects, and virtual threads had to be turned off because an old driver waits for I/O inside `synchronized`. Java 25, the next LTS after 21, has something for all three.

## Switch to JDK 25 first, without new JVM flags

**The first PR changes only the toolchain and the base image, without new flags, so if something looks odd you know it is the JDK.**

Problems usually come from old JVM flags in the startup command:

| You find | What happens |
| --- | --- |
| `-XX:+ZGenerational` | The JVM prints `Ignoring option ZGenerational; support was removed in 24.0` and carries on |
| `-Djava.security.manager` | The JVM won't start: `Enabling a Security Manager is not supported` |
| Warnings about `sun.misc.Unsafe` | A library calls an API that will be removed, so upgrade it |

When the tests are green, put it on one pod for a few days, then compare startup time, heap after GC and p99 with the old pods.

At this step you can already turn virtual threads back on. Since JDK 24, waiting inside `synchronized` no longer occupies the operating system thread (pinning). Waiting in native code (JNI) still does. Java 27 is newer but isn't an LTS, so stop at 25 for a long-running service.

## Cut startup time with the AOT cache

**The AOT cache writes the result of class loading to a file while the image is built, so the JVM doesn't repeat it on every start.**

```dockerfile
FROM eclipse-temurin:25-jre-noble
WORKDIR /build
COPY target/app.jar app.jar
# Extract the jar: the cache has no effect on a fat jar left as it is
RUN java -Djarmode=tools -jar app.jar extract --destination /app
WORKDIR /app
# Train inside the image that runs in production: same JDK, same jars
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar app.jar
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-jar", "app.jar"]
```

The run during the build is called the training run. JEP 483 reports that Spring PetClinic starts about 40% faster; measure your own app.

- `onRefresh` means exit once the Spring context is up. An app that connects to the database at startup, with Flyway for example, needs its own configuration here.
- The cache only works with the exact JDK build and classpath it was trained on. Otherwise the JVM prints a few `[aot]` lines and starts as slowly as before.
- In CI, do a trial run with `-XX:AOTMode=on`. If the cache can't be loaded, the JVM exits with `Unable to use AOT cache.`

## Shrink the heap with compact object headers

**If your heap has many small objects, try `-XX:+UseCompactObjectHeaders`, which cuts each object's header from 12 bytes to 8.**

| `record Point(int x, int y)`, 8 bytes of data | Takes |
| --- | --- |
| Default on Java 25 | 24 bytes, rounded up to a multiple of 8 |
| Flag on, measured with 5 million `Point`s | 16 bytes |

- If the heap is mostly byte arrays of a few KB, it does next to nothing.
- Write down heap after GC and p99 before you turn it on. Java 25 leaves the flag off; from Java 27 it is on by default.
- The flag must match between creating and using the AOT cache. If you add it to `ENTRYPOINT`, add it to the training command too.

## Batch items and limit parallel calls with Stream Gatherers

**Stream Gatherers let you put your own step in the middle of a stream, so batching and limited parallel calls no longer need hand-written code.**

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

Pick up new APIs gradually once the JVM part is done. `ScopedValue` is final in 25 too and has [its own post](https://steelreed.com/en/posts/structured-concurrency-va-scoped-value/); syntax changes from 17 to 25 are in [this post](https://steelreed.com/en/posts/java-17-21-record-sealed-pattern-matching/). If a JDK upgrade PR has `--enable-preview`, ask the author why, since preview APIs can change in the next release.

## Exercises

### Exercise 1: Find out why the JVM ignores the AOT cache

You added an AOT cache and pods still take 9.0 seconds; it was 9.1 before. The log has the line `[aot] shared class paths mismatch`. The Dockerfile trains in the build stage, on `eclipse-temurin:25-jdk`, with `-cp "app-classes.jar:lib/*"`. Production runs `java -jar app.jar` on `eclipse-temurin:25-jre`, pulled fresh every week. Why isn't the cache used, and how do you make sure this error is caught right away next time?

::::deep[Solution to Exercise 1]
The training classpath is `app-classes.jar` plus the whole `lib` directory, while production uses `app.jar`. They differ, so the JVM drops the cache.

After you fix the classpath there is one more problem: build and runtime are two different images, and the `25-jre` tag moves every week. A different JDK build also makes the JVM drop the cache.

The fix is to train inside the stage that runs in production, on the extracted jar, with the same `java -jar app.jar` command, and to pin the base image by digest. Then add a CI step that runs with `-XX:AOTMode=on`. Nobody noticed this error because the JVM only logs the mismatch and carries on. With that step, CI fails at once.
::::

## Useful phrases for interviews

- "We move from one LTS to the next, 21 to 25, and treat it as a runtime upgrade."
- "JDK 24 removed pinning on synchronized, so we could turn virtual threads back on."
- "The AOT cache comes from a training run inside the same image; on a mismatch it's silently ignored."
- "We turn on one JVM flag per release and compare startup, heap after GC and p99."
