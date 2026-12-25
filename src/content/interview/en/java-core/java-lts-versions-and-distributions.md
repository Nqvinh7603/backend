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

Java ships a new version **every 6 months**, but only **LTS** versions (long-term support: 17, 21, 25) get fixes for years. A new project picks the **latest LTS**, today **Java 25**.

```mermaid
flowchart TD
  A["Java 8 LTS"] -->|"4.5 years"| B["Java 11 LTS"]
  B -->|"3 years"| C["Java 17 LTS<br/>minimum for Boot 3, 4"]
  C -->|"2 years"| D["Java 21 LTS"]
  D -->|"2 years"| E["Java 25 LTS<br/>pick for new projects"]
```

**3 points to say:**

1. Production runs **LTS**; other versions get fixes for 6 months only.
2. Spring Boot 3 and 4 need **at least Java 17**.
3. Temurin, Corretto, Oracle JDK are all built from **OpenJDK**.

## 1. How is LTS different?

LTS is like a phone that keeps getting security updates for years.

| Type | Examples | Fixed until |
|---|---|---|
| LTS | 17, 21, 25 | several years |
| Regular | 24, 26, 27 | only until the next release |

## 2. Which distribution should you pick?

Builds from the same OpenJDK source run equally fast; they differ in licence.

- **Temurin, Corretto, Zulu**: free, patched regularly, common in companies.
- **Oracle JDK**: free for a limited time, then patches cost money.

## 3. What did recent LTS versions add that you use daily?

| Version | Features |
|---|---|
| 8 | lambda, Stream, `Optional`, `java.time` |
| 11 | `var`, `HttpClient` |
| 17 | record, text block, sealed class |
| 21 | virtual threads, pattern matching for switch |
| 25 | `ScopedValue`, Stream Gatherers, virtual threads no longer pinned by `synchronized` |

For upgrading an old service, see [Upgrading a service from Java 8 to Java 21](https://steelreed.com/en/interview/java-core/java-8-to-21-upgrade/).

## Follow-up questions

- **The code still runs, why upgrade?** Security fixes end; newer versions also have better GC.
- **How do you keep environments the same?** Pin the JDK version in CI and the Dockerfile.
- **Trap:** "OpenJDK is less stable than Oracle JDK." Since Java 11 they share almost the same source.
