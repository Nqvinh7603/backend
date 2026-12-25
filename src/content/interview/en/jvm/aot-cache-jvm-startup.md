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
  why: "The cache is valid only for the same JDK build and classpath (jars only). On a mismatch the default (`AOTMode=auto`) drops the cache and runs normally, so nobody may notice. Use `-XX:AOTMode=on` to fail loudly."
  wrong:
    - "In a production run the JVM only reads the cache and never repairs it; you retrain with the right classpath."
    - "Stopping at once is what `-XX:AOTMode=on` does; the default is `auto`, where the JVM carries on after a mismatch."
    - "A mismatched cache is ignored entirely, so classes load once, the normal way."
---

## Short answer

The **AOT cache** records loaded and linked classes plus method profiles from **one training run**. Later runs **start and warm up faster**, and the JIT still works as usual (JEP 483, 514, 515).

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

## 1. AOT cache or native image?

| | AOT cache | GraalVM native image |
| --- | --- | --- |
| Startup | faster; JEP 483 reports PetClinic ~40% | fastest, around a hundred ms |
| Code changes | none | reflection and proxies must be declared |
| Long-run throughput | normal JIT | usually lower without PGO |

## 2. Common mistakes?

- Training in the build stage and running in another: different JDK build.
- A directory on the classpath (`target/classes`): the cache accepts jars only.
- No check: add a smoke test with `-XX:AOTMode=on`, which stops the JVM if the cache can't load.

## Follow-up questions

- **How do you train a Spring Boot app?** Run it with `-Dspring.context.exit=onRefresh`: it exits once the context is up.
- **How is it different from classic CDS?** The AOT cache builds on CDS and adds pre-linked classes and JIT profiles.
- **Trap:** "The AOT cache compiles the app to machine code like a native image." It stores loaded classes and profiles; the JIT still runs.
