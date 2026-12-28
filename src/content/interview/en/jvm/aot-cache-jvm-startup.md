---
title: "How does the AOT cache in Java 24–25 make Spring Boot start faster, and how is it different from a GraalVM native image?"
level: senior
access: pro_only
order: 190
subtopic: jvm-internals
tier: extended
tags: [jvm, aot-cache, startup, project-leyden, java-25, graalvm]
posts: [nang-java-21-len-25, docker-cho-spring-boot]
related: [jit-compilation-and-jvm-warmup, compact-object-headers, jvm-class-loading-parent-delegation]
quiz:
  question: "The image trains the AOT cache with `-cp target/classes:lib/*` but runs `java -XX:AOTCache=app.aot -jar app.jar`. What happens?"
  options:
    - "The JVM fixes the cache to match the new classpath on the first run"
    - "The JVM stops right away because it can't load the cache"
    - "The app runs but loads classes twice, doubling metaspace"
    - "The JVM logs an error under `aot` and carries on without the cache"
  answer: 3
  why: "The cache is valid only for the same JDK build and classpath (jars only). On a mismatch the default (`AOTMode=auto`) drops the cache and runs normally, so nobody may notice. Use `-XX:AOTMode=on` to make the JVM stop instead."
  wrong:
    - "In a production run the JVM only reads the cache and never repairs it; you retrain with the right classpath."
    - "Stopping at once is what `-XX:AOTMode=on` does; the default is `auto`, where the JVM carries on after a mismatch."
    - "A mismatched cache is ignored entirely, so classes load once, the normal way."
---

## Short answer

The AOT cache stores loaded and linked classes plus method profiles from one training run. Later runs start faster, and the JIT still works (JEP 483, 514, 515).

```mermaid
flowchart TD
  B["Build image"] --> T["Training run<br/>-XX:AOTCacheOutput=app.aot"]
  T --> R["Production run<br/>-XX:AOTCache=app.aot"]
  R --> Q{"Same JDK, same classpath?"}
  Q -->|"yes"| F["Faster startup"]
  Q -->|"no"| S["Cache dropped, slow as before"]
```

**3 points to say:**

1. Train inside the image you actually run.
2. A different JDK or classpath silently drops the cache.
3. A native image starts faster but loses the JIT.

## 1. The AOT cache removes class loading work at startup

Every time a pod starts, the JVM opens the jars, then reads and links thousands of Spring classes again. Java 25 lets you do that work once, while building the image:

```dockerfile
COPY target/app.jar /tmp/app.jar
RUN java -Djarmode=tools -jar /tmp/app.jar extract --destination /app
WORKDIR /app
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar app.jar
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-jar", "app.jar"]
```

The first `RUN` unpacks the Spring Boot jar; left whole, the cache has no effect. The second starts the app, exits once the context is up and writes the cache. JEP 483 measured Spring PetClinic starting about 40% faster.

## 2. With the wrong classpath the JVM drops the cache and keeps going

The cache works only with the same JDK build and the same classpath as the training run. Training in the build stage and running in a stage with another JDK breaks it. So does a directory such as `target/classes` on the classpath, because the cache accepts jars only.

The default is `AOTMode=auto`: the JVM logs an error under `aot` and starts as slowly as before. Add a smoke test with `-XX:AOTMode=on`, which stops the JVM if the cache can't load.

## 3. Try the AOT cache first, a native image when you need startup around 100 ms

A GraalVM native image compiles the whole app to machine code ahead of time, so it starts fastest. In return, reflection and proxies must be declared, and long-run throughput is usually lower without PGO. For a service that stays up for days the AOT cache fits better: no code changes, and you keep the JIT.

## Follow-up questions

- **How is it different from classic CDS?** The AOT cache builds on CDS and adds pre-linked classes and JIT profiles.
- **What do the profiles do?** The JIT knows early which methods are hot and compiles them sooner.
- **Trap:** The Java 25 AOT cache holds no machine code for your app. Skip the warm-up and the first requests are still slow.
