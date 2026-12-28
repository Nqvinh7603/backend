---
title: "What is LTS and which Java version should a new project use? How do OpenJDK, Oracle JDK, Temurin and Corretto differ?"
level: mid
access: pro
order: 130
subtopic: how-java-runs
tier: extended
tags: [java-versions, jdk, upgrade]
posts: [java-co-ban, bien-va-kieu-du-lieu-java]
related: [jdk-jre-jvm-and-how-java-runs, jit-compilation-and-jvm-warmup, sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
quiz:
  question: "You are starting a new Spring Boot project today. Which Java version should you pick?"
  options:
    - "The latest non-LTS release, since it has the most features"
    - "Java 11, because it is the most common and stable"
    - "Java 25, the latest LTS (or 21 if libraries have not caught up)"
    - "Java 8, because every library supports it"
  answer: 2
  why: "Production should run the latest LTS the framework supports well. A non-LTS release is patched only until the next one, and Spring Boot 3 and 4 need at least Java 17."
  wrong:
    - "A non-LTS release gets fixes for about 6 months, until the next one, so production would have to upgrade constantly."
    - "Java 11 is too old: Spring Boot 3 and 4 need at least Java 17 and will not run on it."
    - "New libraries have dropped Java 8: Spring Boot 3 and later need at least Java 17."
---

## Short answer

Java ships a new version every 6 months, but only LTS versions (long-term support: 17, 21, 25) get fixes for years. A new project picks Java 25.

```mermaid
flowchart TD
  A["Java 8 LTS"] -->|"4.5 years"| B["Java 11 LTS"]
  B -->|"3 years"| C["Java 17 LTS<br/>minimum for Boot 3, 4"]
  C -->|"2 years"| D["Java 21 LTS"]
  D -->|"2 years"| E["Java 25 LTS<br/>pick for new projects"]
```

**3 points to say:**

1. Production runs LTS.
2. Spring Boot 3 and 4 need at least Java 17.
3. Temurin, Corretto, Oracle JDK are all built from OpenJDK.

## 1. Java 26 lost its fixes after six months, Java 25 did not

Java 26 came out in March 2026. When Java 27 arrived in September 2026, Java 26 stopped getting fixes, so anyone running it in production had to upgrade right away. Java 25 is an LTS, so vendors keep patching it for years.

Regular releases are good for trying new features. If a library doesn't work on 25 yet, use 21 for now.

## 2. Temurin, Corretto and Oracle JDK differ in licence

They are built from nearly the same OpenJDK source, so your code behaves the same.

Temurin, Corretto and Zulu have free builds with regular patches and are common in companies. With no special requirement, take Temurin. Oracle JDK is free until one year after the next LTS ships, and after that newer patches cost money in production.

## 3. Features you use daily in each LTS

| Version | Features |
|---|---|
| 8 | lambda, Stream, `Optional`, `java.time` |
| 11 | `HttpClient`; `var` (since Java 10) |
| 17 | record, text block, sealed class |
| 21 | virtual threads, pattern matching for switch |
| 25 | `ScopedValue`; Stream Gatherers and virtual threads no longer pinned by `synchronized` (since Java 24) |

Each row includes what arrived in the regular releases before that LTS. For moving an old service, see [Upgrading a service from Java 8 to Java 21](https://steelreed.com/en/interview/java-core/java-8-to-21-upgrade/).

## Follow-up questions

- **The code still runs, why upgrade?** Security fixes for the old version eventually end, and new frameworks require newer Java.
- **How do you keep environments the same?** Pin the same JDK version in CI and the Dockerfile.
- **Trap:** Believing OpenJDK is less stable, so the company has to buy Oracle JDK. Since Java 11 they share almost the same source; the money goes to support and licensing.
