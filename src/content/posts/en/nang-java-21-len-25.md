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

A Spring Boot service runs on Java 21 in Kubernetes. A new pod needs 9 seconds before it can take requests, so autoscaling is always late when the load jumps. The 2 GB heap is mostly small objects. The team once turned on virtual threads and had to turn them off, because an old driver waits for I/O inside `synchronized`.

Java 25 is the next LTS after 21, and it has something for all three. This upgrade is lighter than going to 17 together with Spring Boot 3, since there is no `javax` to `jakarta` move. The newest release today is Java 27, but it isn't an LTS, so for a long-running service I stop at 25.

## Switch to JDK 25 first, without new JVM flags

The first PR changes only the toolchain and the base image. Leave new flags out, so if something looks odd you know it is the JDK.

What breaks most often is a startup command that still carries old JVM flags. `-XX:+ZGenerational` is harmless: the JVM prints `Ignoring option ZGenerational; support was removed in 24.0` and carries on, because ZGC is always generational now. With `-Djava.security.manager` the JVM won't start: `Enabling a Security Manager is not supported`. And if the log shows warnings about `sun.misc.Unsafe`, some library is calling an API that will be removed, so upgrade that library.

When the tests are green, put it on one pod, leave it there for a few days, and compare startup time, heap after GC and p99 with the old pods.

At this step the team can already turn virtual threads back on. Since JDK 24, a virtual thread that waits inside `synchronized` no longer occupies the operating system thread underneath (this was called pinning), so the old driver no longer causes a bottleneck. A virtual thread that waits inside native code (JNI) is still pinned.

## Cut startup time with the AOT cache

A large part of the 9-second startup is the JVM loading and linking thousands of classes, and it repeats this work on every start. The AOT cache writes the result to a file. You run the application once while building the image, called the training run, and from then on the JVM reads the file instead of repeating the work. JEP 483 reports that the Spring PetClinic sample starts about 40% faster. How much your own app gains is something you have to measure.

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

`onRefresh` means exit as soon as the Spring context is up. That run builds a real context, so an app that connects to the database at startup, with Flyway for example, needs its own configuration for this step.

The cache only works with the exact JDK build and classpath it was trained on. If either differs, the JVM prints a few `[aot]` lines and starts as slowly as before, without stopping. So give CI one trial run with `-XX:AOTMode=on`. In that mode, a JVM that can't load the cache exits with `Unable to use AOT cache.` and you know right away.

## Shrink the heap with compact object headers

Every object in the JVM has a header where the JVM keeps information about it. On Java 25 it is 12 bytes. A `record Point(int x, int y)` has only 8 bytes of data but takes 24, because the JVM also rounds up to a multiple of 8. With `-XX:+UseCompactObjectHeaders` the header shrinks to 8 bytes. I measured 5 million `Point`s on JDK 25, and each one came down to 16 bytes.

If your heap is mostly byte arrays of a few KB, this flag does next to nothing. With lots of small objects, like the service above, it is worth trying, and remember to write down heap after GC and p99 before you turn it on. Java 25 leaves the flag off; from Java 27 it is on by default.

This flag must have the same value when the AOT cache is created and when it is used. A cache created with the flag off can't be used with it on, so if you add the flag to `ENTRYPOINT`, add it to the training command too.

## Batch items and limit parallel calls with Stream Gatherers

With the JVM part done, you can pick up the new APIs as you go. The one I find most useful day to day is Gatherers, which lets you put a step of your own in the middle of a stream. Grouping into batches of 500, or parallel calls with a limit, used to be hand-written.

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

`ScopedValue` is final in 25 too and has [its own post](https://steelreed.com/en/posts/structured-concurrency-va-scoped-value/). If `--enable-preview` shows up in a JDK upgrade PR, ask the author why, since preview APIs can change in the next release. The syntax changes from 17 to 25 are in [this post](https://steelreed.com/en/posts/java-17-21-record-sealed-pattern-matching/).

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
